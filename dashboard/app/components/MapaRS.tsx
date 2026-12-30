'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MapContainer, TileLayer, Marker, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type TierPonto = 'core' | 'expandida';
export type StatusDadosPonto = 'fresh' | 'stale' | 'no_data';
export type EscalaCotaPonto = 'REGUA_M' | 'ALTITUDE_M' | 'SEM_COTA_CHUVA';

export interface EstacaoPontoDetalhe {
  codigo: string;
  cotaObs: number | null;
  cotaAnterior: number | null;
  dataHora: string | null;
  chuvaAdotada: number | null;
  vazaoAdotada: number | null;
  isStale?: boolean;
  idadeLeituraHoras?: number | null;
}

export interface EstacaoData {
  idPonto?: string;
  ordem?: number;
  tier?: TierPonto;
  escala?: EscalaCotaPonto;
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
  cotaCritica?: number;
  cotaInundacao: number;
  lat: number;
  lon: number;
  estacaoDestaqueCodigo?: string | null;
  estacoesComDados?: number;
  totalEstacoes?: number;
  statusDados?: StatusDadosPonto;
  isStale?: boolean;
  idadeLeituraHoras?: number | null;
  observacao?: string | null;
  estacoes?: EstacaoPontoDetalhe[];
}

export interface AlertaMapa {
  id: string;
  severidade?: 'amarelo' | 'laranja' | 'vermelho';
  nivel?: string;
  evento?: string;
  titulo: string;
  descricao?: string;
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
  tierFiltro?: TierPonto | 'all';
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
  severidadeEfetiva: 'amarelo' | 'laranja' | 'vermelho';
  zona: PoligonoZonaRS;
  coordsPrincipal: [number, number][];
  pesoSeveridade: number;
}

const emptySubscribe = () => () => {};

function useIsClientMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function normalizarSeveridade(alerta: AlertaMapa): 'amarelo' | 'laranja' | 'vermelho' {
  const bruto = String(alerta.severidade ?? alerta.nivel ?? '').toLowerCase();
  if (bruto.includes('vermelh') || bruto.includes('perigo grande') || bruto.includes('extreme') || bruto.includes('red')) {
    return 'vermelho';
  }
  if (bruto.includes('laranj') || bruto.includes('perigo') || bruto.includes('severe') || bruto.includes('orange')) {
    return 'laranja';
  }
  const texto = `${alerta.titulo ?? ''} ${alerta.evento ?? ''} ${alerta.descricao ?? ''}`.toLowerCase();
  if (texto.includes('alerta laranja') || texto.includes('laranja')) return 'laranja';
  if (texto.includes('vermelho')) return 'vermelho';
  return 'amarelo';
}

function pesoPorSeveridade(sev: 'amarelo' | 'laranja' | 'vermelho'): number {
  if (sev === 'vermelho') return 3;
  if (sev === 'laranja') return 2;
  return 1;
}

function assinaturaPoligono(coords?: [number, number][]): string {
  if (!Array.isArray(coords) || coords.length === 0) return 'none';
  const amostra = coords.slice(0, 6).map(([lat, lon]) => `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`);
  return `${coords.length}:${amostra.join(';')}`;
}

function criarAssinaturaAlertas(lista: AlertaMapa[]): string {
  if (!Array.isArray(lista) || lista.length === 0) return '';
  return lista
    .map(
      (a) =>
        `${a.id ?? ''}:${normalizarSeveridade(a)}:${a.evento ?? ''}:${a.titulo ?? ''}:${(a.regioes ?? []).slice(0, 4).join(',')}:${assinaturaPoligono(a.poligonoCoords)}`
    )
    .join('|');
}

const POLIGONO_RS_NORTE_SERRA: [number, number][] = [
  [-27.14, -53.78],
  [-27.28, -52.35],
  [-27.68, -51.42],
  [-28.35, -50.65],
  [-29.15, -49.82],
  [-29.52, -50.35],
  [-29.68, -51.45],
  [-29.38, -52.85],
  [-28.92, -54.35],
  [-28.55, -55.75],
  [-27.85, -54.85],
];

const POLIGONO_RS_SUL_CENTRO_OESTE: [number, number][] = [
  [-28.55, -55.75],
  [-28.92, -54.35],
  [-29.38, -52.85],
  [-29.68, -51.45],
  [-29.52, -50.35],
  [-30.45, -50.45],
  [-31.35, -51.25],
  [-32.18, -52.12],
  [-33.58, -53.25],
  [-33.35, -53.65],
  [-32.05, -54.15],
  [-30.88, -55.55],
  [-30.22, -57.58],
  [-29.55, -56.95],
];

const POLIGONOS_ZONAS_RS: PoligonoZonaRS[] = [
  {
    idZona: 'FAIXA_NORTE_SERRA_RS',
    nomeRegiao: 'Norte / Noroeste / Missões / Serra',
    coords: POLIGONO_RS_NORTE_SERRA,
    palavrasChave: [
      'erechim', 'passo fundo', 'norte', 'alto uruguai', 'irai', 'caxias do sul', 'serra',
      'vacaria', 'santa rosa', 'ijui', 'santo angelo', 'missoes', 'noroeste', 'turvo',
    ],
  },
  {
    idZona: 'FAIXA_SUL_CENTRO_OESTE_RS',
    nomeRegiao: 'Centro / Fronteira Oeste / Campanha / Sul',
    coords: POLIGONO_RS_SUL_CENTRO_OESTE,
    palavrasChave: [
      'santa maria', 'bage', 'pelotas', 'rio grande', 'jaguarao', 'camaqua', 'sul',
      'campanha', 'centro', 'uruguaiana', 'alegrete', 'quarai', 'rosario do sul', 'sao borja',
      'porto alegre', 'guaiba', 'taquari', 'pardo', 'santa cruz do sul',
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

function isCoberturaEstadualRS(alerta: AlertaMapa): boolean {
  if (alerta.coberturaEstadualRS === true) return true;
  const regioes = Array.isArray(alerta.regioes) ? alerta.regioes : [];
  if (regioes.length >= 40) return true;
  const textoRegioes = normalizarTexto(regioes.join(' | '));
  return textoRegioes.includes('todo o rio grande do sul') || textoRegioes.includes('todo o estado');
}

function resolverZonasDoAlerta(alerta: AlertaMapa): PoligonoZonaRS[] {
  const textoUnificado = normalizarTexto(
    [alerta.titulo || '', alerta.evento || '', ...(Array.isArray(alerta.regioes) ? alerta.regioes : [])].join(' | ')
  );

  const zonasEncontradas = POLIGONOS_ZONAS_RS.filter((zona) =>
    zona.palavrasChave.some((kw) => textoUnificado.includes(normalizarTexto(kw)))
  );

  return zonasEncontradas.length > 0 ? zonasEncontradas : POLIGONOS_ZONAS_RS;
}

function getNomeAlertaLegivel(alerta: AlertaMapa, severidade: 'amarelo' | 'laranja' | 'vermelho'): string {
  const bruto = (alerta.evento || alerta.titulo || '').trim();
  if (bruto && !normalizarTexto(bruto).startsWith('aviso meteorologico inmet')) {
    return bruto;
  }
  if (severidade === 'laranja') return 'Tempestade — Perigo (INMET)';
  if (severidade === 'vermelho') return 'Tempestade — Grande perigo (INMET)';
  return 'Tempestade — Perigo potencial (INMET)';
}

function getIdPonto(ponto: EstacaoData): string {
  return ponto.idPonto || ponto.codigo;
}

function isDatumSuspeito(ponto: EstacaoData): boolean {
  if (ponto.cotaObs === null || ponto.cotaObs === undefined) return false;
  if (ponto.escala === 'ALTITUDE_M') return true;
  return ponto.cotaInundacao > 0 && ponto.cotaObs > ponto.cotaInundacao * 3;
}

function getCotaCriticaEfetiva(ponto: EstacaoData): number {
  if (typeof ponto.cotaCritica === 'number' && Number.isFinite(ponto.cotaCritica)) {
    return ponto.cotaCritica;
  }
  if (ponto.cotaInundacao > ponto.cotaAlerta) {
    return Number((ponto.cotaAlerta + (ponto.cotaInundacao - ponto.cotaAlerta) * 0.65).toFixed(2));
  }
  return ponto.cotaInundacao;
}

function getTendenciaInfo(ponto: EstacaoData): { seta: '↑' | '↓' | '→'; rotulo: string; cor: string } {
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
  if (ponto.escala === 'ALTITUDE_M') return 'Escala altimétrica (datum)';
  if (ponto.escala === 'SEM_COTA_CHUVA') return 'Sem cota fluviométrica';
  if (isDatumSuspeito(ponto)) return 'Cota fora da escala de régua (revisar datum)';

  if (ponto.cotaObs === null || ponto.cotaObs === undefined || !ponto.cotaInundacao || ponto.cotaInundacao <= 0) {
    return 'N/D';
  }
  return `${Math.round((ponto.cotaObs / ponto.cotaInundacao) * 100)}% da cota de inundação`;
}

function getPrecipitacaoTexto(ponto: EstacaoData): string {
  const chuva = ponto.precipitacaoAcumuladaMm ?? ponto.chuvaAdotada;
  if (chuva === null || chuva === undefined || Number.isNaN(Number(chuva))) return 'N/D';
  return `${Number(chuva).toFixed(1)} mm`;
}

function getStatusBadge(ponto: EstacaoData): { label: string; bg: string; border: string; glow: string } {
  if (ponto.escala === 'SEM_COTA_CHUVA') {
    return { label: 'SÓ CHUVA', bg: '#0284c7', border: '#38bdf8', glow: 'rgba(56, 189, 248, 0.28)' };
  }
  if (ponto.statusDados === 'no_data' || ponto.cotaObs === null || ponto.cotaObs === undefined) {
    return { label: 'SEM DADOS', bg: '#475569', border: '#94a3b8', glow: 'rgba(148, 163, 184, 0.22)' };
  }
  if (isDatumSuspeito(ponto)) {
    return { label: 'DATUM / REVISAR', bg: '#6d28d9', border: '#a78bfa', glow: 'rgba(167, 139, 250, 0.28)' };
  }

  const stalePrefix = ponto.statusDados === 'stale' || ponto.isStale ? 'ATRASADO • ' : '';
  const critica = getCotaCriticaEfetiva(ponto);

  if (ponto.cotaInundacao > 0 && ponto.cotaObs >= ponto.cotaInundacao) {
    return { label: `${stalePrefix}INUNDAÇÃO`, bg: '#dc2626', border: '#ef4444', glow: 'rgba(239, 68, 68, 0.35)' };
  }
  if (critica > 0 && ponto.cotaObs >= critica) {
    return { label: `${stalePrefix}CRÍTICO`, bg: '#e11d48', border: '#f43f5e', glow: 'rgba(244, 63, 94, 0.35)' };
  }
  if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta) {
    return { label: `${stalePrefix}ALERTA`, bg: '#ea580c', border: '#fb923c', glow: 'rgba(251, 146, 60, 0.32)' };
  }
  if (ponto.cotaAlerta > 0 && ponto.cotaObs >= ponto.cotaAlerta * 0.85) {
    return { label: `${stalePrefix}ATENÇÃO`, bg: '#d97706', border: '#fbbf24', glow: 'rgba(251, 191, 36, 0.28)' };
  }
  return { label: `${stalePrefix}NORMAL`, bg: '#059669', border: '#10b981', glow: 'rgba(16, 185, 129, 0.28)' };
}

function getEstiloBrilhoSemBorda(sev: 'amarelo' | 'laranja' | 'vermelho'): L.PathOptions {
  if (sev === 'vermelho') {
    return {
      stroke: false,
      weight: 0,
      opacity: 0,
      fill: true,
      fillColor: '#dc2626',
      fillOpacity: 0.42,
      interactive: false,
      className: 'samh-brilho-vermelho',
    };
  }
  if (sev === 'laranja') {
    return {
      stroke: false,
      weight: 0,
      opacity: 0,
      fill: true,
      fillColor: '#ea580c',
      fillOpacity: 0.48,
      interactive: false,
      className: 'samh-brilho-laranja',
    };
  }
  return {
    stroke: false,
    weight: 0,
    opacity: 0,
    fill: true,
    fillColor: '#eab308',
    fillOpacity: 0.3,
    interactive: false,
    className: 'samh-brilho-amarelo',
  };
}

function createGlowIcon(ponto: EstacaoData, isSelected: boolean) {
  let mainColor = '#10b981';
  let glowColor = 'rgba(16, 185, 129, 0.55)';
  const isNoData = ponto.statusDados === 'no_data' || ponto.cotaObs === null || ponto.cotaObs === undefined;
  const isStale = !isNoData && (ponto.statusDados === 'stale' || Boolean(ponto.isStale));
  const datumSuspeito = isDatumSuspeito(ponto);
  const critica = getCotaCriticaEfetiva(ponto);

  if (isNoData) {
    mainColor = '#94a3b8';
    glowColor = 'rgba(148, 163, 184, 0.45)';
  } else if (datumSuspeito) {
    mainColor = '#8b5cf6';
    glowColor = 'rgba(139, 92, 246, 0.55)';
  } else if (ponto.cotaInundacao > 0 && ponto.cotaObs! >= ponto.cotaInundacao) {
    mainColor = '#ef4444';
    glowColor = 'rgba(239, 68, 68, 0.75)';
  } else if (critica > 0 && ponto.cotaObs! >= critica) {
    mainColor = '#e11d48';
    glowColor = 'rgba(225, 29, 72, 0.72)';
  } else if (ponto.cotaAlerta > 0 && ponto.cotaObs! >= ponto.cotaAlerta) {
    mainColor = '#f97316';
    glowColor = 'rgba(249, 115, 22, 0.75)';
  } else if (ponto.cotaAlerta > 0 && ponto.cotaObs! >= ponto.cotaAlerta * 0.85) {
    mainColor = '#fbbf24';
    glowColor = 'rgba(251, 191, 36, 0.65)';
  }

  const borderStyle = isSelected
    ? 'border: 2.5px solid #ffffff; transform: scale(1.25);'
    : isStale
      ? 'border: 2px dashed #e2e8f0; opacity: 0.94;'
      : 'border: 1.5px solid #042f1e;';

  const pingDuration = isStale ? '3.4s' : '2.1s';
  const pingAnim = isNoData ? 'none' : `samhMarkerPing ${pingDuration} cubic-bezier(0, 0, 0.2, 1) infinite`;

  const html = `
    <div style="position: relative; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
      <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background-color: ${glowColor}; animation: ${pingAnim}; pointer-events: none;"></span>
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

  const ajustarViewport = useCallback(() => {
    map.invalidateSize();
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;

    if (isMobile) {
      map.setView([-30.2, -53.4], 5.35, { animate: false });
      return;
    }

    if (autoFitBounds && pontos && pontos.length > 0 && !hasFittedInitialBounds.current) {
      const validCoords = pontos
        .filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number')
        .map((p) => [p.lat, p.lon] as [number, number]);
      if (validCoords.length > 0) {
        map.fitBounds(L.latLngBounds(validCoords), { padding: [36, 36] });
        hasFittedInitialBounds.current = true;
      }
    } else {
      map.setView(center, zoom, { animate: false });
    }
  }, [center, zoom, pontos, autoFitBounds, map]);

  useEffect(() => {
    const timer = setTimeout(ajustarViewport, 150);
    window.addEventListener('resize', ajustarViewport);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', ajustarViewport);
    };
  }, [ajustarViewport]);

  return null;
}

export default function MapaRS({
  estacoes = [],
  estacaoSelecionadaCodigo,
  tierFiltro = 'all',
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
  const isMounted = useIsClientMounted();
  const [pontosFetch, setPontosFetch] = useState<EstacaoData[] | null>(null);
  const [alertasFetch, setAlertasFetch] = useState<AlertaMapa[] | null>(null);
  const [idSelecionado, setIdSelecionado] = useState<string | null>(null);
  const [indiceAlertaAtivo, setIndiceAlertaAtivo] = useState<number | null>(null);

  void estacaoSelecionadaCodigo;
  void alwaysShowTooltips;

  const pontosInternos = pontosFetch && pontosFetch.length > 0 ? pontosFetch : estacoes;
  const fonteAlertas = alertasFetch !== null ? alertasFetch : alertasInmet;

  useEffect(() => {
    if (!isMounted) return;

    let cancelled = false;
    const queryTier = tierFiltro === 'all' ? '' : `?tier=${encodeURIComponent(tierFiltro)}`;

    const carregarAlertas = async () => {
      try {
        const res = await fetch(`/api/v1/alertas${queryTier}`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const dados: AlertaMapa[] = await res.json();
        if (!cancelled && Array.isArray(dados)) {
          setAlertasFetch(dados);
        }
      } catch (erro) {
        if (!cancelled) console.warn('[MapaRS] Falha ao carregar alertas:', erro);
      }
    };

    const carregarPontos = async () => {
      try {
        const res = await fetch(`/api/v1/stations${queryTier}`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const dados: EstacaoData[] = await res.json();
        if (!cancelled && Array.isArray(dados) && dados.length > 0) {
          setPontosFetch(dados);
          onDataUpdated?.(dados);
        }
      } catch (erro) {
        if (!cancelled) console.error('[MapaRS] Falha ao carregar os pontos:', erro);
      }
    };

    void carregarAlertas();
    if (!enableAutoRefresh) {
      return () => {
        cancelled = true;
      };
    }

    void carregarPontos();
    const timerAlertas = setInterval(() => void carregarAlertas(), refreshIntervalMs);
    const timerPontos = setInterval(() => void carregarPontos(), refreshIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(timerAlertas);
      clearInterval(timerPontos);
    };
  }, [isMounted, tierFiltro, refreshIntervalMs, enableAutoRefresh, onDataUpdated]);

  const pontosVisiveis =
    tierFiltro === 'all'
      ? pontosInternos
      : pontosInternos.filter((p) => (p.tier ?? 'core') === tierFiltro);

  const areasAlertaAtivas: AlertaAreaAtiva[] = (() => {
    if (!Array.isArray(fonteAlertas) || fonteAlertas.length === 0) return [];

    const porZona = new Map<string, AlertaAreaAtiva>();
    let temLaranjaOuVermelho = false;
    let temEstadual = false;

    for (const alertaOriginal of fonteAlertas) {
      const sev = normalizarSeveridade(alertaOriginal);
      if (sev === 'laranja' || sev === 'vermelho') temLaranjaOuVermelho = true;
      if (isCoberturaEstadualRS(alertaOriginal)) temEstadual = true;
    }

    for (const alertaOriginal of fonteAlertas) {
      const sev = normalizarSeveridade(alertaOriginal);
      const peso = pesoPorSeveridade(sev);
      const alerta: AlertaMapa = { ...alertaOriginal, severidade: sev };

      if (isCoberturaEstadualRS(alerta) && (temLaranjaOuVermelho || fonteAlertas.length >= 2)) {
        const zonaNorte = POLIGONOS_ZONAS_RS[0];
        const zonaSul = POLIGONOS_ZONAS_RS[1];

        const sevNorte: 'amarelo' | 'laranja' | 'vermelho' = sev === 'vermelho' ? 'laranja' : 'amarelo';
        const sevSul: 'amarelo' | 'laranja' | 'vermelho' = sev === 'amarelo' ? 'laranja' : sev;

        const atualNorte = porZona.get(zonaNorte.idZona);
        if (!atualNorte || pesoPorSeveridade(sevNorte) > atualNorte.pesoSeveridade) {
          porZona.set(zonaNorte.idZona, {
            chave: zonaNorte.idZona,
            alerta: { ...alerta, severidade: sevNorte },
            severidadeEfetiva: sevNorte,
            zona: zonaNorte,
            coordsPrincipal: zonaNorte.coords,
            pesoSeveridade: pesoPorSeveridade(sevNorte),
          });
        }

        const atualSul = porZona.get(zonaSul.idZona);
        if (!atualSul || pesoPorSeveridade(sevSul) > atualSul.pesoSeveridade) {
          porZona.set(zonaSul.idZona, {
            chave: zonaSul.idZona,
            alerta: { ...alerta, severidade: sevSul },
            severidadeEfetiva: sevSul,
            zona: zonaSul,
            coordsPrincipal: zonaSul.coords,
            pesoSeveridade: pesoPorSeveridade(sevSul),
          });
        }
        continue;
      }

      const zonas = resolverZonasDoAlerta(alerta);
      for (const zona of zonas) {
        const atual = porZona.get(zona.idZona);
        if (!atual || peso > atual.pesoSeveridade) {
          porZona.set(zona.idZona, {
            chave: zona.idZona,
            alerta,
            severidadeEfetiva: sev,
            zona,
            coordsPrincipal: zona.coords,
            pesoSeveridade: peso,
          });
        }
      }
    }

    if (temEstadual && porZona.size === 1) {
      const unico = Array.from(porZona.values())[0];
      const outraZona =
        unico.zona.idZona === 'FAIXA_NORTE_SERRA_RS' ? POLIGONOS_ZONAS_RS[1] : POLIGONOS_ZONAS_RS[0];
      const outraSev: 'amarelo' | 'laranja' = unico.severidadeEfetiva === 'laranja' ? 'amarelo' : 'laranja';
      porZona.set(outraZona.idZona, {
        chave: outraZona.idZona,
        alerta: { ...unico.alerta, severidade: outraSev },
        severidadeEfetiva: outraSev,
        zona: outraZona,
        coordsPrincipal: outraZona.coords,
        pesoSeveridade: pesoPorSeveridade(outraSev),
      });
    }

    return Array.from(porZona.values()).sort((a, b) => a.pesoSeveridade - b.pesoSeveridade);
  })();

  const indiceSeguro =
    areasAlertaAtivas.length === 0 || indiceAlertaAtivo === null
      ? null
      : Math.min(indiceAlertaAtivo, areasAlertaAtivas.length - 1);

  const alertaAtivoDetalhe =
    indiceSeguro !== null ? areasAlertaAtivas[indiceSeguro] ?? null : null;

  const handleSelecionarPonto = (ponto: EstacaoData) => {
    const id = getIdPonto(ponto);
    setIndiceAlertaAtivo(null);
    setIdSelecionado(id);
    onSelectEstacao?.(id);
  };

  const pontoSelecionado = idSelecionado
    ? pontosVisiveis.find((p) => getIdPonto(p) === idSelecionado || p.codigo === idSelecionado) ?? null
    : null;

  if (!isMounted) {
    return (
      <div
        style={{ backgroundColor: '#06291c', borderRadius: '16px', position: 'relative', zIndex: 1, isolation: 'isolate' }}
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
  const cidadeSel = pontoSelecionado ? (pontoSelecionado.cidadeReferencia || pontoSelecionado.nome).toUpperCase() : '';
  const baciaSel = pontoSelecionado ? (pontoSelecionado.baciaNome || pontoSelecionado.rio).toUpperCase() : '';
  const estacoesVinculadas = pontoSelecionado?.estacoes ?? [];

  const metricBoxStyle = {
    backgroundColor: '#0b442e',
    border: '1px solid #1d7a56',
    borderRadius: '12px',
    padding: '12px 14px',
  };

  const assinaturaAtual = criarAssinaturaAlertas(fonteAlertas);

  return (
    <div
      style={{ borderRadius: '16px', position: 'relative', zIndex: 1, isolation: 'isolate', overflow: 'hidden', maxWidth: '100%' }}
      className="samh-mapa-wrapper w-full h-full min-h-[340px] border border-[#14533a]"
    >
      <style>{`
        @keyframes samhMarkerPing {
          0% { transform: scale(0.85); opacity: 0.72; }
          70% { transform: scale(1.75); opacity: 0; }
          100% { transform: scale(1.75); opacity: 0; }
        }
        @keyframes samhBrilhoSuaveAmarelo {
          0%, 100% { fill-opacity: 0.22; }
          50% { fill-opacity: 0.36; }
        }
        @keyframes samhBrilhoSuaveLaranja {
          0%, 100% { fill-opacity: 0.42; }
          50% { fill-opacity: 0.62; }
        }
        @keyframes samhBrilhoSuaveVermelho {
          0%, 100% { fill-opacity: 0.36; }
          50% { fill-opacity: 0.56; }
        }
        .samh-brilho-amarelo {
          animation: samhBrilhoSuaveAmarelo 9.0s ease-in-out infinite;
          stroke: none !important;
        }
        .samh-brilho-laranja {
          animation: samhBrilhoSuaveLaranja 9.0s ease-in-out infinite;
          stroke: none !important;
        }
        .samh-brilho-vermelho {
          animation: samhBrilhoSuaveVermelho 8.5s ease-in-out infinite;
          stroke: none !important;
        }
        .leaflet-container { z-index: 1 !important; width: 100% !important; max-width: 100% !important; }
        .leaflet-pane, .leaflet-top, .leaflet-bottom { z-index: 2 !important; }
        @media (max-width: 768px) {
          .samh-mapa-wrapper { height: 64dvh !important; min-height: 360px !important; margin: 0 auto !important; }
          .samh-inmet-btn { top: 10px !important; right: 10px !important; padding: 12px 18px !important; font-size: 16px !important; }
          .samh-inmet-card { top: 72px !important; right: 10px !important; left: 10px !important; width: auto !important; max-width: none !important; }
        }
      `}</style>

      <div style={{ borderRadius: '16px' }} className="w-full h-full min-h-[340px] overflow-hidden">
        <MapContainer center={center} zoom={zoom} zoomSnap={0.1} zoomDelta={0.25} scrollWheelZoom={true} className="w-full h-full min-h-[340px]">
          <MapController center={center} zoom={zoom} pontos={pontosVisiveis} autoFitBounds={autoFitBounds} />
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" detectRetina={true} />

          {showAlertOverlay &&
            areasAlertaAtivas.map((item) => (
              <Polygon
                key={`${item.chave}-${assinaturaAtual.slice(0, 24)}`}
                positions={item.coordsPrincipal}
                interactive={false}
                pathOptions={getEstiloBrilhoSemBorda(item.severidadeEfetiva)}
              />
            ))}

          {pontosVisiveis.map((ponto, idx) => {
            const id = getIdPonto(ponto);
            const isSelected = idSelecionado === id;
            return (
              <Marker
                key={`${id}-${idx}`}
                position={[ponto.lat, ponto.lon]}
                icon={createGlowIcon(ponto, isSelected)}
                zIndexOffset={isSelected ? 200 : 50}
                eventHandlers={{ click: () => handleSelecionarPonto(ponto) }}
              />
            );
          })}
        </MapContainer>
      </div>

      {showAlertOverlay && areasAlertaAtivas.length > 0 && !alertaAtivoDetalhe && !pontoSelecionado && (
        <button
          type="button"
          className="samh-inmet-btn"
          onClick={() => setIndiceAlertaAtivo(areasAlertaAtivas.length - 1)}
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            zIndex: 10,
            backgroundColor: '#062e1f',
            border: '2px solid #facc15',
            borderRadius: '14px',
            padding: '14px 24px',
            minHeight: '56px',
            color: '#fef08a',
            fontSize: '20px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 10px 28px rgba(0,0,0,0.58)',
          }}
        >
          Ver aviso INMET ({areasAlertaAtivas.length})
        </button>
      )}

      {showAlertOverlay && alertaAtivoDetalhe && indiceSeguro !== null && !pontoSelecionado && (
        <div
          className="samh-inmet-card"
          style={{
            position: 'absolute',
            top: '84px',
            right: '14px',
            zIndex: 15,
            backgroundColor: '#062e1f',
            border: `2px solid ${alertaAtivoDetalhe.severidadeEfetiva === 'laranja' ? '#f97316' : '#facc15'}`,
            borderRadius: '18px',
            padding: '22px 24px',
            width: 'min(92vw, 580px)',
            maxHeight: 'calc(100% - 102px)',
            overflowY: 'auto',
            color: '#ffffff',
            boxShadow: '0 18px 42px rgba(0,0,0,0.72)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            <span
              style={{
                fontSize: '16px',
                fontWeight: 900,
                textTransform: 'uppercase',
                color: alertaAtivoDetalhe.severidadeEfetiva === 'laranja' ? '#fb923c' : '#fef08a',
              }}
            >
              INMET • {alertaAtivoDetalhe.severidadeEfetiva.toUpperCase()} ({indiceSeguro + 1}/{areasAlertaAtivas.length})
            </span>
            <button
              type="button"
              onClick={() => setIndiceAlertaAtivo(null)}
              style={{
                backgroundColor: '#0b442e',
                border: '1px solid #248a62',
                borderRadius: '10px',
                color: '#ffffff',
                padding: '6px 14px',
                fontSize: '16px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, marginBottom: '8px', lineHeight: 1.25 }}>
            {getNomeAlertaLegivel(alertaAtivoDetalhe.alerta, alertaAtivoDetalhe.severidadeEfetiva)}
          </div>
          <div style={{ fontSize: '16px', color: '#d1fae5', lineHeight: 1.45 }}>
            Área monitorada: <strong>{alertaAtivoDetalhe.zona.nomeRegiao}</strong>
          </div>
          {alertaAtivoDetalhe.alerta.descricao && (
            <div style={{ fontSize: '14px', color: '#ecfdf5', marginTop: '10px', lineHeight: 1.4 }}>
              {alertaAtivoDetalhe.alerta.descricao}
            </div>
          )}
          {areasAlertaAtivas.length > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '16px' }}>
              <button
                type="button"
                onClick={() => setIndiceAlertaAtivo((indiceSeguro - 1 + areasAlertaAtivas.length) % areasAlertaAtivas.length)}
                style={{
                  backgroundColor: '#0b442e',
                  border: '1px solid #248a62',
                  borderRadius: '10px',
                  color: '#ffffff',
                  padding: '10px 18px',
                  fontSize: '15px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Anterior
              </button>
              <button
                type="button"
                onClick={() => setIndiceAlertaAtivo((indiceSeguro + 1) % areasAlertaAtivas.length)}
                style={{
                  backgroundColor: '#0b442e',
                  border: '1px solid #248a62',
                  borderRadius: '10px',
                  color: '#ffffff',
                  padding: '10px 18px',
                  fontSize: '15px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Próximo →
              </button>
            </div>
          )}
          {alertaAtivoDetalhe.alerta.fonte && (
            <div style={{ fontSize: '14px', color: '#86efac', marginTop: '12px', wordBreak: 'break-word' }}>
              Fonte: {alertaAtivoDetalhe.alerta.fonte}
            </div>
          )}
        </div>
      )}

      {pontoSelecionado && statusSel && tendenciaSel && (
        <div
          style={{
            position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            zIndex: 99999, backgroundColor: '#062e1f', opacity: 1, borderRadius: '22px',
            border: `2px solid ${statusSel.border}`, padding: '22px', width: '500px', maxWidth: '92vw',
            maxHeight: '88vh', overflowY: 'auto', boxShadow: `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px ${statusSel.glow}`, color: '#ffffff',
          }}
          className="font-sans"
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid #165c41', paddingBottom: '14px', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em', color: '#6ee7b7', textTransform: 'uppercase' }}>
                  {pontoSelecionado.baciaCod ? `${pontoSelecionado.baciaCod} • ` : ''}{baciaSel}
                </span>
                <span style={{ backgroundColor: statusSel.bg, color: '#ffffff', borderRadius: '999px', padding: '2px 10px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  {statusSel.label}
                </span>
              </div>
              <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0, lineHeight: 1.2 }}>{cidadeSel}</h3>
              <div style={{ fontSize: '12px', color: '#a7f3d0', marginTop: '4px' }}>
                {pontoSelecionado.rio} • Estação: {pontoSelecionado.estacaoDestaqueCodigo || pontoSelecionado.codigo}
              </div>
            </div>
            <button type="button" onClick={() => setIdSelecionado(null)} style={{ backgroundColor: '#0b442e', border: '1px solid #248a62', borderRadius: '10px', color: '#ffffff', padding: '6px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
              ✕
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '14px' }}>
            <div style={metricBoxStyle}>
              <div style={{ fontSize: '10px', color: '#a7f3d0', textTransform: 'uppercase', fontWeight: 700 }}>Cota Observada</div>
              <div style={{ fontSize: '20px', fontWeight: 800, marginTop: '4px' }}>
                {pontoSelecionado.cotaObs !== null && pontoSelecionado.cotaObs !== undefined ? `${pontoSelecionado.cotaObs.toFixed(2)} m` : 'N/D'}
              </div>
              <div style={{ fontSize: '11px', color: tendenciaSel.cor, marginTop: '2px' }}>{tendenciaSel.seta} {tendenciaSel.rotulo}</div>
            </div>
            <div style={metricBoxStyle}>
              <div style={{ fontSize: '10px', color: '#a7f3d0', textTransform: 'uppercase', fontWeight: 700 }}>Precipitação</div>
              <div style={{ fontSize: '20px', fontWeight: 800, marginTop: '4px' }}>{chuvaSel}</div>
              <div style={{ fontSize: '11px', color: '#d1fae5', marginTop: '2px' }}>{percentualSel}</div>
            </div>
            <div style={metricBoxStyle}>
              <div style={{ fontSize: '10px', color: '#a7f3d0', textTransform: 'uppercase', fontWeight: 700 }}>Limites (Alerta / Crítico)</div>
              <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '4px' }}>
                {pontoSelecionado.cotaAlerta.toFixed(2)} m / {getCotaCriticaEfetiva(pontoSelecionado).toFixed(2)} m
              </div>
              <div style={{ fontSize: '11px', color: '#d1fae5', marginTop: '2px' }}>Inundação: {pontoSelecionado.cotaInundacao.toFixed(2)} m</div>
            </div>
            <div style={metricBoxStyle}>
              <div style={{ fontSize: '10px', color: '#a7f3d0', textTransform: 'uppercase', fontWeight: 700 }}>Telemetria</div>
              <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '4px' }}>
                {pontoSelecionado.estacoesComDados ?? 0}/{pontoSelecionado.totalEstacoes ?? estacoesVinculadas.length} estações
              </div>
              <div style={{ fontSize: '11px', color: '#d1fae5', marginTop: '2px' }}>
                {pontoSelecionado.idadeLeituraHoras !== null && pontoSelecionado.idadeLeituraHoras !== undefined
                  ? `Idade: ${pontoSelecionado.idadeLeituraHoras}h`
                  : pontoSelecionado.dataHora || 'Sem leitura recente'}
              </div>
            </div>
          </div>

          {pontoSelecionado.observacao && (
            <div style={{ ...metricBoxStyle, marginBottom: '12px', fontSize: '12px', color: '#d1fae5' }}>
              {pontoSelecionado.observacao}
            </div>
          )}
                    {pontoSelecionado.observacao && (
            <div style={{ ...metricBoxStyle, marginBottom: '12px', fontSize: '12px', color: '#d1fae5' }}>
              {pontoSelecionado.observacao}
            </div>
          )}

          {pontoSelecionado.escala === 'ALTITUDE_M' &&
            pontoSelecionado.estacoes?.some((e) => e.cotaObs !== null && e.cotaObs !== undefined) && (
              <div style={{ ...metricBoxStyle, marginBottom: '12px', fontSize: '12px', color: '#ddd6fe' }}>
                Referência altimétrica (datum) registada:{' '}
                <strong>
                  {Number(
                    pontoSelecionado.estacoes.find((e) => e.cotaObs !== null && e.cotaObs !== undefined)?.cotaObs
                  ).toFixed(2)}{' '}
                  m
                </strong>{' '}
                — não utilizada no índice de inundação.
              </div>
            )}
        </div>
      )}
    </div>
  );
}
