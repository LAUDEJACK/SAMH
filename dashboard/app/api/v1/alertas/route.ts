import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface AlertaNormalizado {
  id: string;
  severidade: 'amarelo' | 'laranja' | 'vermelho';
  evento: string;
  titulo: string;
  inicio?: string;
  fim?: string;
  estados: string[];
  geocodes: string[];
  regioes: string[];
  coberturaEstadualRS?: boolean;
  poligonoCoords?: [number, number][];
  url?: string;
  fonte?: string;
}

function mapearSeveridade(item: Record<string, unknown>): 'amarelo' | 'laranja' | 'vermelho' {
  const raw = String(
    item.aviso_cor ?? item.severidade ?? item.id_severidade ?? item.cor ?? ''
  )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (
    raw.includes('vermelho') ||
    raw.includes('grande perigo') ||
    raw === '3' ||
    raw === 'vermelha'
  ) {
    return 'vermelho';
  }
  if (
    raw.includes('laranja') ||
    raw === '2' ||
    (raw.includes('perigo') && !raw.includes('potencial'))
  ) {
    return 'laranja';
  }
  return 'amarelo';
}

function extrairPoligonoLatLng(poligonoRaw: unknown): [number, number][] | undefined {
  if (!poligonoRaw) return undefined;

  try {
    const geo =
      typeof poligonoRaw === 'string'
        ? (JSON.parse(poligonoRaw) as { type?: string; coordinates?: unknown })
        : (poligonoRaw as { type?: string; coordinates?: unknown });

    if (!geo || typeof geo !== 'object' || !Array.isArray(geo.coordinates)) {
      return undefined;
    }

    const anelExterno =
      geo.type === 'MultiPolygon'
        ? ((geo.coordinates as unknown[][][][])?.[0]?.[0] ?? [])
        : ((geo.coordinates as unknown[][][])?.[0] ?? []);

    if (!Array.isArray(anelExterno) || anelExterno.length < 3) {
      return undefined;
    }

    const convertidos: [number, number][] = [];
    for (const par of anelExterno) {
      if (Array.isArray(par) && par.length >= 2) {
        const lon = Number(par[0]);
        const lat = Number(par[1]);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          convertidos.push([lat, lon]);
        }
      }
    }

    return convertidos.length >= 3 ? convertidos : undefined;
  } catch {
    return undefined;
  }
}

function afetaRioGrandeDoSul(item: Record<string, unknown>): boolean {
  if (item.encerrado === true) return false;

  const municipiosStr = String(item.municipios ?? '').toUpperCase();
  if (municipiosStr.includes('- RS')) return true;

  const estados = item.estados;
  if (Array.isArray(estados) && estados.some((uf) => String(uf).toUpperCase().trim() === 'RS')) {
    return true;
  }
  if (typeof estados === 'string' && estados.toUpperCase().split(/[,;\s]+/).includes('RS')) {
    return true;
  }

  const texto = JSON.stringify({
    estados: item.estados,
    regioes: item.regioes,
    mesorregioes: item.mesorregioes,
    areas_afetadas: item.areas_afetadas,
    geocodes: item.geocodes,
  }).toUpperCase();

  return (
    texto.includes('RIO GRANDE DO SUL') ||
    texto.includes('RIO-GRANDENSE') ||
    texto.includes('"RS"')
  );
}

function extrairRegioesRS(item: Record<string, unknown>): {
  regioes: string[];
  coberturaEstadualRS: boolean;
} {
  const municipiosStr = String(item.municipios ?? '');
  let rsMuns: string[] = [];

  if (municipiosStr.trim()) {
    rsMuns = municipiosStr
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m.toUpperCase().includes('- RS'))
      .map((m) => m.replace(/\s*-\s*RS.*$/i, '').trim())
      .filter(Boolean);
  }

  const regioesRaw = item.regioes ?? item.mesorregioes ?? item.areas_afetadas;
  let regioesLista: string[] = [];

  if (Array.isArray(regioesRaw)) {
    regioesLista = regioesRaw.map((r) => String(r).trim()).filter(Boolean);
  } else if (typeof regioesRaw === 'string' && regioesRaw.trim()) {
    regioesLista = regioesRaw.split(/[,;|]/).map((r) => r.trim()).filter(Boolean);
  }

  const regioesRS = regioesLista.filter((r) => {
    const n = r
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return (
      n.includes('rio-grandense') ||
      n.includes('rio grande do sul') ||
      n.includes('porto alegre') ||
      n.includes('rs')
    );
  });

  const coberturaEstadualRS = rsMuns.length >= 40 || regioesRS.length >= 4;

  if (coberturaEstadualRS) {
    return {
      regioes: ['Todo o Rio Grande do Sul'],
      coberturaEstadualRS: true,
    };
  }

  if (rsMuns.length > 0) {
    return {
      regioes: rsMuns,
      coberturaEstadualRS: false,
    };
  }

  if (regioesRS.length > 0) {
    return {
      regioes: regioesRS,
      coberturaEstadualRS: false,
    };
  }

  if (regioesLista.length > 0) {
    return {
      regioes: regioesLista,
      coberturaEstadualRS: false,
    };
  }

  return {
    regioes: ['Rio Grande do Sul'],
    coberturaEstadualRS: false,
  };
}

export async function GET() {
  try {
    const response = await fetch('https://apiprevmet3.inmet.gov.br/avisos/ativos', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SAMH-PVIC/1.0)',
        Accept: 'application/json, text/plain, */*',
        Referer: 'https://avisos.inmet.gov.br/',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return NextResponse.json([], { status: 200 });
    }

    const payload = (await response.json()) as { hoje?: unknown[] };
    const listaHoje = Array.isArray(payload?.hoje) ? payload.hoje : [];

    const alertasRS: AlertaNormalizado[] = listaHoje
      .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object'))
      .filter(afetaRioGrandeDoSul)
      .map((item, idx) => {
        const severidade = mapearSeveridade(item);
        const eventoRaw =
          item.descricao ??
          item.evento ??
          item.icone ??
          item.aviso ??
          'Aviso Meteorológico';
        const evento = String(eventoRaw).trim() || 'Aviso Meteorológico';

        const rotuloSeveridade =
          severidade === 'vermelho'
            ? 'Alerta Vermelho'
            : severidade === 'laranja'
              ? 'Alerta Laranja'
              : 'Alerta Amarelo';

        const inicio =
          typeof item.inicio === 'string'
            ? item.inicio
            : typeof item.data_inicio === 'string'
              ? `${item.data_inicio} ${String(item.hora_inicio ?? '').trim()}`.trim()
              : undefined;

        const fim =
          typeof item.fim === 'string'
            ? item.fim
            : typeof item.data_fim === 'string'
              ? `${item.data_fim} ${String(item.hora_fim ?? '').trim()}`.trim()
              : undefined;

        const geocodesRaw = item.geocodes;
        const geocodes = Array.isArray(geocodesRaw)
          ? geocodesRaw.map((g) => String(g).trim()).filter(Boolean)
          : [];

        const { regioes, coberturaEstadualRS } = extrairRegioesRS(item);

        return {
          id: String(item.id ?? item.id_aviso ?? item.codigo ?? `inmet-hoje-${idx}`),
          severidade,
          evento,
          titulo: `${rotuloSeveridade}: ${evento}`,
          inicio,
          fim,
          estados: ['RS'],
          geocodes,
          regioes,
          coberturaEstadualRS,
          poligonoCoords: extrairPoligonoLatLng(item.poligono),
          url: 'https://avisos.inmet.gov.br',
          fonte: 'INMET (apiprevmet3.inmet.gov.br/avisos/ativos)',
        };
      });

    return NextResponse.json(alertasRS, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error) {
    console.warn(
      '[SAMH API Alertas] Falha ao consultar apiprevmet3.inmet.gov.br/avisos/ativos:',
      error
    );
    return NextResponse.json([], { status: 200 });
  }
}
