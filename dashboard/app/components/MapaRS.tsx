'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface EstacaoPontoDetalhe {
  codigo: string;
  cotaObs: number | null;
  cotaAnterior: number | null;
  dataHora: string | null;
  chuvaAdotada: number | null;
  vazaoAdotada: number | null;
}

export interface EstacaoData {
  idPonto?: string;
  ordem?: number;
  codigo: string;
  nome: string;
  rio: string;
  subBaciaDnaee: string;
  codSubBacia: number;
  baciaCod?: string | null;
  baciaNome?: string | null;
  cidadeReferencia?: string | null;
  cotaObs: number | null;
  cotaAnterior?: number | null;
  cotaPrev: number | null;
  precipitacaoAcumuladaMm?: number | null;
  dataHora?: string | null;
  chuvaAdotada?: number | null;
  vazaoAdotada?: number | null;
  cotaAlerta: number;
  cotaInundacao: number;
  lat: number;
  lon: number;
  estacaoDestaqueCodigo?: string | null;
  estacoesComDados?: number;
  totalEstacoes?: number;
  estacoes?: EstacaoPontoDetalhe[];
}

export interface AlertaMapa {
  id: string;
  severidade: 'amarelo' | 'laranja' | 'vermelho';
  evento?: string;
  titulo: string;
  inicio?: string;
  fim?: string;
  geocodes?: string[];
  regioes: string[];
  coberturaEstadualRS?: boolean;
  poligonoCoords?: [number, number][];
  url?: string;
  fonte?: string;
}

interface MapaRSProps {
  estacoes?: EstacaoData[];
  estacaoSelecionadaCodigo?: string;
  zoom?: number;
  center?: [number, number];
  onSelectEstacao?: (codigo: string) => void;
  onDataUpdated?: (estacoes: EstacaoData[]) => void;
  alwaysShowTooltips?: boolean;
  autoFitBounds?: boolean;
  refreshIntervalMs?: number;
  enableAutoRefresh?: boolean;
  alertasInmet?: AlertaMapa[];
  showAlertOverlay?: boolean;
}

interface PoligonoZonaRS {
  idZona: string;
  nomeRegiao: string;
  coords: [number, number][];
  palavrasChave: string[];
}

interface AlertaAreaAtiva {
  chave: string;
  alerta: AlertaMapa;
  zona: PoligonoZonaRS;
  coordsSuavizadas: [number, number][];
  coordsAura: [number, number][];
  pesoSeveridade: number;
}

function suavizarPoligonoCantos(
  pontos: [number, number][],
  iteracoes = 2,
  razaoCorte = 0.14
): [number, number][] {
  if (pontos.length < 3) return pontos;

  let atual = [...pontos];
  for (let passo = 0; passo < iteracoes; passo++) {
    const proximo: [number, number][] = [];
    const n = atual.length;

    for (let i = 0; i < n; i++) {
      const p0 = atual[i];
      const p1 = atual[(i + 1) % n];

      const q: [number, number] = [
        p0[0] + (p1[0] - p0[0]) * razaoCorte,
        p0[1] + (p1[1] - p0[1]) * razaoCorte,
      ];
      const r: [number, number] = [
        p0[0] + (p1[0] - p0[0]) * (1 - razaoCorte),
        p0[1] + (p1[1] - p0[1]) * (1 - razaoCorte),
      ];

      proximo.push(q, r);
    }

    atual = proximo;
  }

  return atual;
}

function expandirPoligonoAura(
  pontos: [number, number][],
  escala = 1.012
): [number, number][] {
  if (pontos.length < 3) return pontos;

  const centroLat = pontos.reduce((acc, p) => acc + p[0], 0) / pontos.length;
  const centroLon = pontos.reduce((acc, p) => acc + p[1], 0) / pontos.length;

  return pontos.map(([lat, lon]) => [
    centroLat + (lat - centroLat) * escala,
    centroLon + (lon - centroLon) * escala,
  ]);
}

function criarAssinaturaAlertas(lista: AlertaMapa[]): string {
  if (!Array.isArray(lista) || lista.length === 0) return '';
  return lista
    .map(
      (a, i) =>
        `${i}:${a.id ?? ''}:${a.severidade}:${a.titulo ?? ''}:${(a.regioes ?? []).join(',')}:${a.poligonoCoords?.length ?? 0}`
    )
    .join('|');
}

const POLIGONO_ESTADO_RS: [number, number][] = [
  [-27.14, -53.78],
  [-27.28, -52.35],
  [-27.68, -51.42],
  [-28.35, -50.65],
  [-29.15, -49.82],
  [-30.15, -50.35],
  [-31.35, -51.25],
  [-32.18, -52.12],
  [-33.58, -53.25],
  [-33.35, -53.65],
  [-32.05, -54.15],
  [-30.88, -55.55],
  [-30.22, -57.58],
  [-29.75, -57.12],
  [-28.65, -55.95],
  [-27.85, -54.85],
];

const POLIGONOS_ZONAS_RS: PoligonoZonaRS[] = [
  {
    idZona: 'CENTRO_SUL_CAMPANHA',
    nomeRegiao: 'Centro / Campanha / Sul',
    coords: [
      [-29.25, -55.35],
      [-29.22, -52.25],
      [-30.05, -51.45],
      [-31.65, -51.95],
      [-32.45, -53.35],
      [-31.35, -55.45],
    ],
    palavrasChave: [
      'santa maria',
      'bage',
      'pelotas',
      'rio grande',
      'jaguarao',
      'camaqua',
      'sul',
      'campanha',
      'centro',
      'central',
      'vacacai',
      'jacui',
      'lagoa mirim',
      'lagoa dos patos',
    ],
  },
  {
    idZona: 'VALES_METROPOLITANA_SERRA',
    nomeRegiao: 'Vales / Metropolitana / Serra',
    coords: [
      [-28.85, -52.75],
      [-28.65, -50.55],
      [-29.75, -50.25],
      [-30.35, -51.25],
      [-29.95, -52.65],
    ],
    palavrasChave: [
      'porto alegre',
      'canoas',
      'sao leopoldo',
      'montenegro',
      'triunfo',
      'guaiba',
      'sinos',
      'cai',
      'gravatai',
      'taquari',
      'pardo',
      'santa cruz do sul',
      'estrela',
      'mucum',
      'caxias do sul',
      'serra',
      'metropolitana',
      'vacaria',
    ],
  },
  {
    idZona: 'FRONTEIRA_OESTE_MISSOES',
    nomeRegiao: 'Fronteira Oeste / Noroeste / Missões',
    coords: [
      [-27.55, -55.25],
      [-27.85, -53.95],
      [-29.35, -54.35],
      [-30.75, -56.55],
      [-29.65, -57.25],
    ],
    palavrasChave: [
      'uruguaiana',
      'alegrete',
      'quarai',
      'rosario do sul',
      'sao borja',
      'itaki',
      'santa rosa',
      'sao luiz gonzaga',
      'ijui',
      'santo angelo',
      'missoes',
      'noroeste',
      'turvo',
      'ibicui',
      'oeste',
    ],
  },
  {
    idZona: 'NORTE_ALTO_URUGUAI',
    nomeRegiao: 'Norte / Alto Uruguai',
    coords: [
      [-27.15, -53.65],
      [-27.25, -51.35],
      [-28.55, -51.55],
      [-28.65, -53.75],
    ],
    palavrasChave: [
      'erechim',
      'passo fundo',
      'norte',
      'alto uruguai',
      'irai',
      'frederico westphalen',
      'soledade',
      'carazinho',
    ],
  },
];

function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function pesoPorSeveridade(sev: AlertaMapa['severidade']): number {
  if (sev === 'vermelho') return 3;
  if (sev === 'laranja') return 2;
  return 1;
}

function isCoberturaEstadualRS(alerta: AlertaMapa): boolean {
  if (alerta.coberturaEstadualRS === true) return true;

  const regioes = Array.isArray(alerta.regioes) ? alerta.regioes : [];
  if (regioes.length >= 40) return true;

  const textoRegioes = normalizarTexto(regioes.join(' | '));
  if (
    textoRegioes.includes('todo o rio grande do sul') ||
    textoRegioes.includes('todo o estado')
  ) {
    return true;
  }

  return false;
}

function resolverZonasDoAlerta(alerta: AlertaMapa): PoligonoZonaRS[] {
  const partesTexto: string[] = [
    alerta.titulo || '',
    alerta.evento || '',
    ...(Array.isArray(alerta.regioes) ? alerta.regioes : []),
  ];
  const textoUnificado = normalizarTexto(partesTexto.join(' | '));

  const zonasEncontradas = POLIGONOS_ZONAS_RS.filter((zona) =>
    zona.palavrasChave.some((kw) => textoUnificado.includes(normalizarTexto(kw)))
  );

  if (zonasEncontradas.length >= 3) {
    return [
      {
        idZona: 'ESTADO_RS_COMPLETO',
        nomeRegiao: 'Todo o Rio Grande do Sul',
        coords: POLIGONO_ESTADO_RS,
        palavrasChave: [],
      },
    ];
  }

  if (zonasEncontradas.length > 0) {
    return zonasEncontradas;
  }

  return [POLIGONOS_ZONAS_RS[0]];
}

function getIdPonto(ponto: EstacaoData): string {
  return ponto.idPonto || ponto.codigo;
}

function getTendenciaInfo(ponto: EstacaoData): {
  seta: '↑' | '↓' | '→';
  rotulo: string;
  cor: string;
} {
  const atual = ponto.cotaObs;
  const anterior = ponto.cotaAnterior ?? ponto.cotaPrev;

  if (atual === null || atual === undefined || anterior === null || anterior === undefined) {
    return { seta: '→', rotulo: 'Sem tendência', cor: '#d1fae5' };
  }

  const diff = atual - anterior;
  if (diff > 0.005) return { seta: '↑', rotulo: 'Subindo', cor: '#fda4af' };
  if (diff < -0.005) return { seta: '↓', rotulo: 'Descendo', cor: '#6ee7b7' };
  return { seta: '→', rotulo: 'Estável', cor: '#fcd34d' };
}

function getPercentualInundacao(ponto: EstacaoData): string {
  if (
    ponto.cotaObs === null ||
    ponto.cotaObs === undefined ||
    !ponto.cotaInundacao ||
    ponto.cotaInundacao <= 0
  ) {
    return 'N/D';
  }
  const pct = Math.round((ponto.cotaObs / ponto.cotaInundacao) * 100);
  return `${pct}% da cota de inundação`;
}

function getPrecipitacaoTexto(ponto: EstacaoData): string {
  const chuva = ponto.precipitacaoAcumuladaMm ?? ponto.chuvaAdotada;
  if (chuva === null || chuva === undefined || Number.isNaN(Number(chuva))) {
    return 'N/D';
  }
  return `${Number(chuva).toFixed(1)} mm`;
}

function getStatusBadge(ponto: EstacaoData): { label: string; bg: string } {
  if (ponto.cotaObs === null || ponto.cotaObs === undefined) {
    return { label: 'SEM DADOS', bg: '#475569' };
  }
  if (ponto.cotaInundacao > 0 && ponto.cotaObs >= ponto.cotaInundacao) {
    return { label: 'INUNDAÇÃO', bg: '#dc2626' };
  }
  if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta) {
    return { label: 'ALERTA', bg: '#ea580c' };
  }
  if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta * 0.85) {
    return { label: 'ATENÇÃO', bg: '#d97706' };
  }
  return { label: 'NORMAL', bg: '#059669' };
}

function getEstiloPoligonoPrincipal(sev: AlertaMapa['severidade']): L.PathOptions {
  if (sev === 'vermelho') {
    return {
      color: '#ef4444',
      weight: 3.2,
      opacity: 0.95,
      fill: false,
      fillOpacity: 0,
      lineJoin: 'round',
      lineCap: 'round',
      className: 'samh-polygon-principal-vermelho',
    };
  }
  if (sev === 'laranja') {
    return {
      color: '#f97316',
      weight: 3.2,
      opacity: 0.95,
      fill: false,
      fillOpacity: 0,
      lineJoin: 'round',
      lineCap: 'round',
      className: 'samh-polygon-principal-laranja',
    };
  }
  return {
    color: '#eab308',
    weight: 3.2,
    opacity: 0.95,
    fill: false,
    fillOpacity: 0,
    lineJoin: 'round',
    lineCap: 'round',
    className: 'samh-polygon-principal-amarelo',
  };
}

function getEstiloPoligonoAura(sev: AlertaMapa['severidade']): L.PathOptions {
  if (sev === 'vermelho') {
    return {
      color: '#f87171',
      weight: 7,
      opacity: 0.35,
      fill: false,
      fillOpacity: 0,
      lineJoin: 'round',
      lineCap: 'round',
      className: 'samh-polygon-aura-vermelho',
    };
  }
  if (sev === 'laranja') {
    return {
      color: '#fb923c',
      weight: 7,
      opacity: 0.35,
      fill: false,
      fillOpacity: 0,
      lineJoin: 'round',
      lineCap: 'round',
      className: 'samh-polygon-aura-laranja',
    };
  }
  return {
    color: '#facc15',
    weight: 7,
    opacity: 0.35,
    fill: false,
    fillOpacity: 0,
    lineJoin: 'round',
    lineCap: 'round',
    className: 'samh-polygon-aura-amarelo',
  };
}

function createGlowIcon(ponto: EstacaoData, isSelected: boolean) {
  let mainColor = '#10b981';
  let glowColor = 'rgba(16, 185, 129, 0.55)';

  if (ponto.cotaObs === null || ponto.cotaObs === undefined) {
    mainColor = '#94a3b8';
    glowColor = 'rgba(148, 163, 184, 0.45)';
  } else if (ponto.cotaInundacao > 0 && ponto.cotaObs >= ponto.cotaInundacao) {
    mainColor = '#ef4444';
    glowColor = 'rgba(239, 68, 68, 0.75)';
  } else if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta) {
    mainColor = '#f97316';
    glowColor = 'rgba(249, 115, 22, 0.75)';
  } else if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta * 0.85) {
    mainColor = '#fbbf24';
    glowColor = 'rgba(251, 191, 36, 0.65)';
  }

  const borderStyle = isSelected
    ? 'border: 2.5px solid #ffffff; transform: scale(1.25);'
    : 'border: 1.5px solid #042f1e;';

  const html = `
    <div style="position: relative; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
      <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background-color: ${glowColor}; animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite; pointer-events: none;"></span>
      <span style="position: relative; width: 14px; height: 14px; border-radius: 50%; background-color: ${mainColor}; ${borderStyle} box-shadow: 0 0 8px ${mainColor}; pointer-events: none;"></span>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-leaflet-marker',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function MapController({
  center,
  zoom,
  pontos,
  autoFitBounds,
}: {
  center: [number, number];
  zoom: number;
  pontos: EstacaoData[];
  autoFitBounds: boolean;
}) {
  const map = useMap();
  const hasFittedInitialBounds = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
      if (autoFitBounds && pontos && pontos.length > 0 && !hasFittedInitialBounds.current) {
        const validCoords = pontos
          .filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number')
          .map((p) => [p.lat, p.lon] as [number, number]);
        if (validCoords.length > 0) {
          map.fitBounds(L.latLngBounds(validCoords), { padding: [36, 36] });
          hasFittedInitialBounds.current = true;
        }
      } else {
        map.setView(center, zoom);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [center, zoom, pontos, autoFitBounds, map]);

  return null;
}

export default function MapaRS({
  estacoes = [],
  estacaoSelecionadaCodigo,
  zoom = 6.2,
  center = [-29.95, -53.4],
  onSelectEstacao,
  onDataUpdated,
  alwaysShowTooltips = false,
  autoFitBounds = false,
  refreshIntervalMs = 60_000,
  enableAutoRefresh = true,
  alertasInmet = [],
  showAlertOverlay = true,
}: MapaRSProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [pontosInternos, setPontosInternos] = useState<EstacaoData[]>(estacoes);
  const [alertasInternos, setAlertasInternos] = useState<AlertaMapa[]>(alertasInmet);
  const [idSelecionado, setIdSelecionado] = useState<string | null>(null);
  const [indiceAlertaAtivo, setIndiceAlertaAtivo] = useState<number | null>(null);
  const ultimaAssinaturaAlertasRef = useRef<string>(criarAssinaturaAlertas(alertasInmet));

  void estacaoSelecionadaCodigo;
  void alwaysShowTooltips;

  useEffect(() => {
    if (estacoes && estacoes.length > 0) {
      setPontosInternos(estacoes);
    }
  }, [estacoes]);

  useEffect(() => {
    if (!Array.isArray(alertasInmet)) return;
    const novaAssinatura = criarAssinaturaAlertas(alertasInmet);
    if (novaAssinatura !== ultimaAssinaturaAlertasRef.current) {
      ultimaAssinaturaAlertasRef.current = novaAssinatura;
      setAlertasInternos(alertasInmet);
    }
  }, [alertasInmet]);

  const buscarPontosAtualizados = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/stations', { cache: 'no-store' });
      if (!response.ok) return;

      const dados: EstacaoData[] = await response.json();
      if (Array.isArray(dados) && dados.length > 0) {
        setPontosInternos(dados);
        if (onDataUpdated) {
          onDataUpdated(dados);
        }
      }
    } catch (erro) {
      console.error('[MapaRS] Falha ao carregar os pontos:', erro);
    }
  }, [onDataUpdated]);

  const buscarAlertasAtualizados = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/alertas', { cache: 'no-store' });
      if (!response.ok) return;

      const dados: AlertaMapa[] = await response.json();
      if (Array.isArray(dados)) {
        const assinatura = criarAssinaturaAlertas(dados);
        ultimaAssinaturaAlertasRef.current = assinatura;
        setAlertasInternos(dados);
      }
    } catch (erro) {
      console.warn('[MapaRS] Falha ao carregar alertas:', erro);
    }
  }, []);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;

    buscarAlertasAtualizados();
    if (!enableAutoRefresh) return;

    buscarPontosAtualizados();
    const timerPontos = setInterval(buscarPontosAtualizados, refreshIntervalMs);
    const timerAlertas = setInterval(buscarAlertasAtualizados, refreshIntervalMs);

    return () => {
      clearInterval(timerPontos);
      clearInterval(timerAlertas);
    };
  }, [isMounted, enableAutoRefresh, refreshIntervalMs, buscarPontosAtualizados, buscarAlertasAtualizados]);

  const fonteAlertas = alertasInternos.length > 0 ? alertasInternos : alertasInmet;

  const areasAlertaAtivas: AlertaAreaAtiva[] = (() => {
    if (!Array.isArray(fonteAlertas) || fonteAlertas.length === 0) return [];

    const itens: AlertaAreaAtiva[] = [];

    for (let idx = 0; idx < fonteAlertas.length; idx++) {
      const alerta = fonteAlertas[idx];
      const peso = pesoPorSeveridade(alerta.severidade);
      const idAlerta = alerta.id || alerta.titulo || `alerta-${idx}`;

      if (Array.isArray(alerta.poligonoCoords) && alerta.poligonoCoords.length >= 3) {
        const coordsValidas = alerta.poligonoCoords.filter(
          (par): par is [number, number] =>
            Array.isArray(par) &&
            par.length >= 2 &&
            Number.isFinite(Number(par[0])) &&
            Number.isFinite(Number(par[1]))
        );

        if (coordsValidas.length >= 3) {
          const lats = coordsValidas.map((c) => c[0]);
          const lons = coordsValidas.map((c) => c[1]);
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          const minLon = Math.min(...lons);
          const maxLon = Math.max(...lons);

          const recorteDentroRS =
            minLat >= -34.2 &&
            maxLat <= -26.8 &&
            minLon >= -58.0 &&
            maxLon <= -49.5;

          if (recorteDentroRS) {
            const resumoRegioes =
              Array.isArray(alerta.regioes) && alerta.regioes.length > 0
                ? alerta.regioes.slice(0, 6).join(', ')
                : 'Área Afetada (INMET)';

            const zonaCustom: PoligonoZonaRS = {
              idZona: `INMET_GEO_${idAlerta}`,
              nomeRegiao: resumoRegioes,
              coords: coordsValidas,
              palavrasChave: [],
            };

            itens.push({
              chave: `${zonaCustom.idZona}__${idx}`,
              alerta,
              zona: zonaCustom,
              coordsSuavizadas: coordsValidas,
              coordsAura: expandirPoligonoAura(coordsValidas, 1.008),
              pesoSeveridade: peso,
            });
            continue;
          }
        }
      }

      if (isCoberturaEstadualRS(alerta)) {
        const zonaEstado: PoligonoZonaRS = {
          idZona: 'ESTADO_RS_COMPLETO',
          nomeRegiao: 'Todo o Rio Grande do Sul',
          coords: POLIGONO_ESTADO_RS,
          palavrasChave: [],
        };

        const coordsSuavizadas = suavizarPoligonoCantos(zonaEstado.coords, 2, 0.14);
        itens.push({
          chave: `${zonaEstado.idZona}__${idAlerta}__${idx}`,
          alerta,
          zona: zonaEstado,
          coordsSuavizadas,
          coordsAura: expandirPoligonoAura(coordsSuavizadas, 1.012),
          pesoSeveridade: peso,
        });
        continue;
      }

      const zonas = resolverZonasDoAlerta(alerta);
      for (let zIdx = 0; zIdx < zonas.length; zIdx++) {
        const zona = zonas[zIdx];
        const coordsSuavizadas = suavizarPoligonoCantos(zona.coords, 2, 0.16);
        itens.push({
          chave: `${zona.idZona}__${idAlerta}__${idx}__${zIdx}`,
          alerta,
          zona,
          coordsSuavizadas,
          coordsAura: expandirPoligonoAura(coordsSuavizadas, 1.012),
          pesoSeveridade: peso,
        });
      }
    }

    return itens.sort((a, b) => a.pesoSeveridade - b.pesoSeveridade);
  })();

  useEffect(() => {
    if (areasAlertaAtivas.length === 0) {
      setIndiceAlertaAtivo((prev) => (prev !== null ? null : prev));
      return;
    }
    if (indiceAlertaAtivo !== null && indiceAlertaAtivo >= areasAlertaAtivas.length) {
      setIndiceAlertaAtivo(areasAlertaAtivas.length - 1);
    }
  }, [areasAlertaAtivas.length, indiceAlertaAtivo]);

  const alertaAtivoDetalhe =
    indiceAlertaAtivo !== null ? areasAlertaAtivas[indiceAlertaAtivo] ?? null : null;

  const abrirAlertaMaisSevero = () => {
    if (areasAlertaAtivas.length === 0) return;
    setIndiceAlertaAtivo(areasAlertaAtivas.length - 1);
  };

  const handleSelecionarPonto = (ponto: EstacaoData) => {
    const id = getIdPonto(ponto);
    setIndiceAlertaAtivo(null);
    setIdSelecionado(id);
    if (onSelectEstacao) {
      onSelectEstacao(id);
    }
  };

  const pontoSelecionado = idSelecionado
    ? pontosInternos.find((p) => getIdPonto(p) === idSelecionado || p.codigo === idSelecionado) ?? null
    : null;

  if (!isMounted) {
    return (
      <div
        style={{
          backgroundColor: '#06291c',
          borderRadius: '16px',
          position: 'relative',
          zIndex: 1,
          isolation: 'isolate',
        }}
        className="w-full h-full min-h-[300px] flex items-center justify-center text-emerald-300 text-xs border border-[#14533a]"
      >
        Carregando Geoprocessamento do RS...
      </div>
    );
  }

  const statusSel = pontoSelecionado ? getStatusBadge(pontoSelecionado) : null;
  const tendenciaSel = pontoSelecionado ? getTendenciaInfo(pontoSelecionado) : null;
  const percentualSel = pontoSelecionado ? getPercentualInundacao(pontoSelecionado) : null;
  const chuvaSel = pontoSelecionado ? getPrecipitacaoTexto(pontoSelecionado) : null;
  const cidadeSel = pontoSelecionado
    ? (pontoSelecionado.cidadeReferencia || pontoSelecionado.nome).toUpperCase()
    : '';
  const baciaSel = pontoSelecionado
    ? (pontoSelecionado.baciaNome || pontoSelecionado.rio).toUpperCase()
    : '';
  const estacoesVinculadas = pontoSelecionado?.estacoes ?? [];

  const metricBoxStyle = {
    backgroundColor: '#0b442e',
    border: '1px solid #1d7a56',
    borderRadius: '12px',
    padding: '12px 14px',
  };

  return (
    <div
      style={{
        borderRadius: '16px',
        position: 'relative',
        zIndex: 1,
        isolation: 'isolate',
        overflow: 'hidden',
      }}
      className="w-full h-full min-h-[300px] border border-[#14533a]"
    >
      <style>{`
        @keyframes pulsarBordaAlerta {
          0%, 100% {
            stroke-opacity: 0.98;
            stroke-width: 3.2;
          }
          50% {
            stroke-opacity: 0.25;
            stroke-width: 5.2;
          }
        }
        @keyframes pulsarAuraAlerta {
          0%, 100% {
            stroke-opacity: 0.4;
          }
          50% {
            stroke-opacity: 0.08;
          }
        }
        .samh-polygon-principal-amarelo,
        .samh-polygon-principal-laranja,
        .samh-polygon-principal-vermelho {
          fill: none !important;
          fill-opacity: 0 !important;
          animation: pulsarBordaAlerta 1.8s ease-in-out infinite;
        }
        .samh-polygon-aura-amarelo,
        .samh-polygon-aura-laranja,
        .samh-polygon-aura-vermelho {
          fill: none !important;
          fill-opacity: 0 !important;
          animation: pulsarAuraAlerta 1.8s ease-in-out infinite;
        }
        .leaflet-container {
          z-index: 1 !important;
        }
        .leaflet-pane,
        .leaflet-top,
        .leaflet-bottom {
          z-index: 2 !important;
        }
      `}</style>

      <div style={{ borderRadius: '16px' }} className="w-full h-full min-h-[300px] overflow-hidden">
        <MapContainer
          center={center}
          zoom={zoom}
          zoomSnap={0.1}
          zoomDelta={0.25}
          scrollWheelZoom={true}
          className="w-full h-full min-h-[300px]"
        >
          <MapController
            center={center}
            zoom={zoom}
            pontos={pontosInternos}
            autoFitBounds={autoFitBounds}
          />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            detectRetina={true}
          />

          {showAlertOverlay &&
            areasAlertaAtivas.map((item) => (
              <Polygon
                key={`${item.chave}__aura`}
                positions={item.coordsAura}
                interactive={false}
                pathOptions={getEstiloPoligonoAura(item.alerta.severidade)}
              />
            ))}

          {showAlertOverlay &&
            areasAlertaAtivas.map((item) => (
              <Polygon
                key={item.chave}
                positions={item.coordsSuavizadas}
                interactive={false}
                pathOptions={getEstiloPoligonoPrincipal(item.alerta.severidade)}
              />
            ))}

          {pontosInternos.map((ponto, idx) => {
            const id = getIdPonto(ponto);
            const isSelected = idSelecionado === id;

            return (
              <Marker
                key={`${id}-${idx}`}
                position={[ponto.lat, ponto.lon]}
                icon={createGlowIcon(ponto, isSelected)}
                zIndexOffset={50}
                eventHandlers={{
                  click: () => handleSelecionarPonto(ponto),
                }}
              />
            );
          })}
        </MapContainer>
      </div>

      {showAlertOverlay && areasAlertaAtivas.length > 0 && !alertaAtivoDetalhe && !pontoSelecionado && (
        <button
          type="button"
          onClick={abrirAlertaMaisSevero}
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            zIndex: 10,
            backgroundColor: '#062e1f',
            border: '1px solid #facc15',
            borderRadius: '9px',
            padding: '6px 11px',
            color: '#fef08a',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.02em',
            cursor: 'pointer',
            boxShadow: '0 8px 20px rgba(0,0,0,0.5)',
          }}
        >
          Ver aviso INMET ({areasAlertaAtivas.length})
        </button>
      )}

      {showAlertOverlay && alertaAtivoDetalhe && indiceAlertaAtivo !== null && !pontoSelecionado && (
        <div
          style={{
            position: 'absolute',
            top: '46px',
            right: '10px',
            zIndex: 15,
            backgroundColor: '#062e1f',
            border: '1.5px solid #facc15',
            borderRadius: '14px',
            padding: '12px 14px',
            width: '270px',
            maxWidth: 'calc(100% - 20px)',
            maxHeight: 'calc(100% - 58px)',
            overflowY: 'auto',
            color: '#ffffff',
            boxShadow: '0 14px 32px rgba(0,0,0,0.65)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: '#fef08a' }}>
              INMET • {alertaAtivoDetalhe.alerta.severidade.toUpperCase()} ({indiceAlertaAtivo + 1}/{areasAlertaAtivas.length})
            </span>
            <button
              type="button"
              onClick={() => setIndiceAlertaAtivo(null)}
              style={{
                backgroundColor: '#0b442e',
                border: '1px solid #248a62',
                borderRadius: '6px',
                color: '#ffffff',
                padding: '2px 7px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ fontSize: '13px', fontWeight: 800, marginBottom: '6px', lineHeight: 1.25 }}>
            {alertaAtivoDetalhe.alerta.titulo}
          </div>
          <div style={{ fontSize: '11px', color: '#d1fae5', lineHeight: 1.35 }}>
            Área monitorada: <strong>{alertaAtivoDetalhe.zona.nomeRegiao}</strong>
          </div>
          {areasAlertaAtivas.length > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginTop: '8px' }}>
              <button
                type="button"
                onClick={() =>
                  setIndiceAlertaAtivo(
                    (indiceAlertaAtivo - 1 + areasAlertaAtivas.length) % areasAlertaAtivas.length
                  )
                }
                style={{
                  backgroundColor: '#0b442e',
                  border: '1px solid #248a62',
                  borderRadius: '6px',
                  color: '#ffffff',
                  padding: '3px 8px',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Anterior
              </button>
              <button
                type="button"
                onClick={() => setIndiceAlertaAtivo((indiceAlertaAtivo + 1) % areasAlertaAtivas.length)}
                style={{
                  backgroundColor: '#0b442e',
                  border: '1px solid #248a62',
                  borderRadius: '6px',
                  color: '#ffffff',
                  padding: '3px 8px',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Próximo →
              </button>
            </div>
          )}
          {alertaAtivoDetalhe.alerta.fonte && (
            <div style={{ fontSize: '10px', color: '#86efac', marginTop: '6px', wordBreak: 'break-word' }}>
              Fonte: {alertaAtivoDetalhe.alerta.fonte}
            </div>
          )}
        </div>
      )}

      {pontoSelecionado && statusSel && tendenciaSel && (
        <div
          style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 99999,
            backgroundColor: '#062e1f',
            opacity: 1,
            borderRadius: '22px',
            border: '2px solid #248a62',
            padding: '22px',
            width: '500px',
            maxWidth: '92vw',
            maxHeight: '88vh',
            overflowY: 'auto',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
            color: '#ffffff',
          }}
          className="font-sans"
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
              borderBottom: '1px solid #165c41',
              paddingBottom: '14px',
              marginBottom: '16px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', color: '#6ee7b7', textTransform: 'uppercase' }}>
                  {pontoSelecionado.baciaCod ? `${pontoSelecionado.baciaCod} • ` : ''}
                  {baciaSel}
                </span>
                <span
                  style={{
                    backgroundColor: statusSel.bg,
                    color: '#ffffff',
                    borderRadius: '999px',
                    padding: '2px 10px',
                    fontSize: '10px',
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  {statusSel.label}
                </span>
              </div>

              <div style={{ fontSize: '20px', fontWeight: 800, lineHeight: 1.2, color: '#ffffff', textTransform: 'uppercase' }}>
                {cidadeSel}
              </div>

              <div style={{ fontSize: '12px', color: '#d1fae5', marginTop: '4px' }}>
                Rio / Corpo hídrico: <strong style={{ color: '#ffffff' }}>{pontoSelecionado.rio}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIdSelecionado(null);
              }}
              style={{
                backgroundColor: '#0b442e',
                border: '1px solid #248a62',
                borderRadius: '10px',
                color: '#ffffff',
                padding: '6px 11px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
              aria-label="Fechar detalhes"
            >
              ✕
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '12px',
            }}
          >
            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Estações com dados</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                {pontoSelecionado.estacoesComDados ?? 0} / {pontoSelecionado.totalEstacoes ?? 0}
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Estação destaque</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                {pontoSelecionado.estacaoDestaqueCodigo || 'N/D'}
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Cota atual</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                {pontoSelecionado.cotaObs !== null ? `${pontoSelecionado.cotaObs} m` : 'N/D'}
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Tendência</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: tendenciaSel.cor }}>
                {tendenciaSel.seta} {tendenciaSel.rotulo}
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Cota de alerta</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#fcd34d' }}>
                {pontoSelecionado.cotaAlerta} m
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Cota de inundação</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#fca5a5' }}>
                {pontoSelecionado.cotaInundacao} m
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Precipitação</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
                {chuvaSel}
              </div>
            </div>

            <div style={metricBoxStyle}>
              <div style={{ fontSize: '11px', color: '#a7f3d0', marginBottom: '4px' }}>Nível em relação à inundação</div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>
                {percentualSel}
              </div>
            </div>
          </div>

          {estacoesVinculadas.length > 0 && (
            <div style={{ marginTop: '14px', fontSize: '11px', color: '#a7f3d0' }}>
              Estações vinculadas: {estacoesVinculadas.map((e) => e.codigo).join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
