import { NextResponse } from 'next/server';
import { createClient, type Client } from '@libsql/client';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const require = createRequire(import.meta.url);

interface SqliteStatementLike {
  all: (...params: unknown[]) => unknown[];
}

interface SqliteDatabaseLike {
  prepare: (sql: string) => SqliteStatementLike;
  close: () => void;
}

type BetterSqlite3Constructor = new (
  filename: string,
  options?: { readonly?: boolean; fileMustExist?: boolean }
) => SqliteDatabaseLike;

interface EstacaoOficialJson {
  codigo: string;
  nome?: string;
  municipio?: string;
  tipo?: string;
  escala?: string;
}

interface LimitesPontoJson {
  cotaAlertaM: number;
  cotaInundacaoM: number;
  maxCotaReguaM?: number;
  idadeMaximaLeituraHoras?: number;
}

interface PontoReferenciaJson {
  idPonto: string;
  ordem: number;
  baciaCod: string;
  baciaNome: string;
  cidadeReferencia: string;
  rio: string;
  regiaoHidrografica: string;
  lat: number;
  lon: number;
  estacaoOficial: EstacaoOficialJson;
  estacoesPrioritarias?: string[];
  baciasCatalogoAlternativas?: string[];
  limites: LimitesPontoJson;
  observacao?: string | null;
}

interface EstacoesReferenciaArquivoJson {
  versao?: string;
  uf?: string;
  fonteUnicaVerdade?: boolean;
  atualizadoEm?: string;
  pontos: PontoReferenciaJson[];
}

interface BaciaCatalogoJson {
  bacia_cod?: string;
  bacia_nome?: string;
  regiao_hidrografica?: string;
  codigos_estacao?: Array<string | number>;
}

interface LeituraRow {
  codigo_estacao: string;
  cota_observada: number | null;
  data_hora: string;
  chuva_adotada: number | null;
  vazao_adotada: number | null;
}

export type StatusDadosPonto = 'fresh' | 'stale' | 'no_data';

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

type MapaEstacoes = Map<string, EstacaoPontoDetalhe>;

export interface PontoReferenciaResposta {
  idPonto: string;
  ordem: number;
  codigo: string;
  nome: string;
  cidadeReferencia: string;
  rio: string;
  subBaciaDnaee: string;
  codSubBacia: number;
  baciaCod: string;
  baciaNome: string;
  lat: number;
  lon: number;
  cotaAlerta: number;
  cotaInundacao: number;
  cotaObs: number | null;
  cotaAnterior: number | null;
  cotaPrev: number | null;
  dataHora: string | null;
  chuvaAdotada: number | null;
  vazaoAdotada: number | null;
  precipitacaoAcumuladaMm: number | null;
  estacaoDestaqueCodigo: string | null;
  estacoesComDados: number;
  totalEstacoes: number;
  statusDados: StatusDadosPonto;
  isStale: boolean;
  idadeLeituraHoras: number | null;
  estacoes: EstacaoPontoDetalhe[];
}

const MAX_COTA_REGUA_PADRAO_M = 45.0;
const IDADE_MAX_HORAS_PADRAO = 6.0;
const JANELA_HISTORICO_PADRAO_DIAS = 30;
const JANELA_HISTORICO_MAX_DIAS = 90;

const DASHBOARD_DATA_DIR = path.join(process.cwd(), 'data');
const REF_JSON_PATH = path.join(DASHBOARD_DATA_DIR, 'estacoes_referencia.json');
const CATALOGO_JSON_PATH = path.join(DASHBOARD_DATA_DIR, 'samh_25_bacias_estacoes_rs.json');
const DEFAULT_DB_PATH = path.join(DASHBOARD_DATA_DIR, 'samh_data.db');

const FALLBACK_PONTOS_19: PontoReferenciaJson[] = [
  {
    idPonto: 'P01_TAQUARI_MUCUM',
    ordem: 1,
    baciaCod: 'G040',
    baciaNome: 'Taquari-Antas',
    cidadeReferencia: 'Muçum',
    rio: 'Rio Taquari',
    regiaoHidrografica: 'Guaíba',
    lat: -29.1667,
    lon: -51.8694,
    estacaoOficial: { codigo: '86510000', nome: 'MUÇUM', municipio: 'MUÇUM', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 18.0, cotaInundacaoM: 22.0, maxCotaReguaM: 33.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P02_TAQUARI_ESTRELA',
    ordem: 2,
    baciaCod: 'G040',
    baciaNome: 'Taquari-Antas',
    cidadeReferencia: 'Estrela',
    rio: 'Rio Taquari',
    regiaoHidrografica: 'Guaíba',
    lat: -29.5017,
    lon: -51.9617,
    estacaoOficial: { codigo: '86879300', nome: 'ESTRELA', municipio: 'LAJEADO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 17.0, cotaInundacaoM: 19.0, maxCotaReguaM: 28.5, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P03_CAI_MONTENEGRO',
    ordem: 3,
    baciaCod: 'G030',
    baciaNome: 'Caí',
    cidadeReferencia: 'Montenegro',
    rio: 'Rio Caí',
    regiaoHidrografica: 'Guaíba',
    lat: -29.6889,
    lon: -51.4614,
    estacaoOficial: { codigo: '87271100', nome: 'MONTENEGRO', municipio: 'MONTENEGRO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 5.0, cotaInundacaoM: 6.0, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P04_SINOS_SAO_LEOPOLDO',
    ordem: 4,
    baciaCod: 'G020',
    baciaNome: 'Sinos',
    cidadeReferencia: 'São Leopoldo',
    rio: 'Rio dos Sinos',
    regiaoHidrografica: 'Guaíba',
    lat: -29.7603,
    lon: -51.1472,
    estacaoOficial: { codigo: '87382000', nome: 'SÃO LEOPOLDO', municipio: 'SÃO LEOPOLDO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 4.5, cotaInundacaoM: 5.1, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P05_GRAVATAI_CANOAS',
    ordem: 5,
    baciaCod: 'G010',
    baciaNome: 'Gravataí',
    cidadeReferencia: 'Canoas',
    rio: 'Rio Gravataí',
    regiaoHidrografica: 'Guaíba',
    lat: -29.9178,
    lon: -51.1836,
    estacaoOficial: { codigo: '87406000', nome: 'ALBATROZ', municipio: 'CANOAS', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 4.0, cotaInundacaoM: 4.8, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P06_ALTO_JACUI_SALTO',
    ordem: 6,
    baciaCod: 'G050',
    baciaNome: 'Alto Jacuí',
    cidadeReferencia: 'Salto do Jacuí',
    rio: 'Rio Jacuí',
    regiaoHidrografica: 'Guaíba',
    lat: -29.0864,
    lon: -53.2147,
    estacaoOficial: { codigo: '85290000', nome: 'UHE JACUÍ ARROIO LAJEADO PELADO', municipio: 'SALTO DO JACUÍ', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 5.0, cotaInundacaoM: 6.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P07_BAIXO_JACUI_TRIUNFO',
    ordem: 7,
    baciaCod: 'G070',
    baciaNome: 'Baixo Jacuí',
    cidadeReferencia: 'Triunfo',
    rio: 'Rio Jacuí',
    regiaoHidrografica: 'Guaíba',
    lat: -29.9417,
    lon: -51.7222,
    estacaoOficial: { codigo: '87010000', nome: 'TRIUNFO', municipio: 'TRIUNFO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 4.5, cotaInundacaoM: 5.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P08_GUAIBA_PORTO_ALEGRE',
    ordem: 8,
    baciaCod: 'G080',
    baciaNome: 'Guaíba',
    cidadeReferencia: 'Porto Alegre',
    rio: 'Lago Guaíba',
    regiaoHidrografica: 'Guaíba',
    lat: -30.0346,
    lon: -51.2177,
    estacaoOficial: { codigo: '87450004', nome: 'CAIS MAUÁ C6', municipio: 'PORTO ALEGRE', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 3.0, cotaInundacaoM: 3.6, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P09_VACACAI_SANTA_MARIA',
    ordem: 9,
    baciaCod: 'G060',
    baciaNome: 'Vacacaí-Vacacaí Mirim',
    cidadeReferencia: 'Santa Maria',
    rio: 'Rio Vacacaí / Vacacaí Mirim',
    regiaoHidrografica: 'Guaíba',
    lat: -29.6842,
    lon: -53.8069,
    estacaoOficial: { codigo: '76115400', nome: 'PCH SALTO DO GUASSUPI MONTANTE', municipio: 'QUEVEDOS', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 5.5, cotaInundacaoM: 6.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P10_PARDO_SANTA_CRUZ',
    ordem: 10,
    baciaCod: 'G090',
    baciaNome: 'Pardo',
    cidadeReferencia: 'Santa Cruz do Sul',
    rio: 'Rio Pardo',
    regiaoHidrografica: 'Guaíba',
    lat: -29.7175,
    lon: -52.4258,
    estacaoOficial: { codigo: '85820000', nome: 'SANTA CRUZ DO SUL', municipio: 'SANTA CRUZ DO SUL', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 6.0, cotaInundacaoM: 7.5, maxCotaReguaM: 45.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P11_IBICUI_ALEGRETE',
    ordem: 11,
    baciaCod: 'U050',
    baciaNome: 'Ibicuí',
    cidadeReferencia: 'Alegrete',
    rio: 'Rio Ibicuí / Ibirapuitã',
    regiaoHidrografica: 'Uruguai',
    lat: -29.7839,
    lon: -55.7919,
    estacaoOficial: { codigo: '76750000', nome: 'ALEGRETE', municipio: 'ALEGRETE', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 8.5, cotaInundacaoM: 9.7, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P12_QUARAI_QUARAI',
    ordem: 12,
    baciaCod: 'U060',
    baciaNome: 'Quaraí',
    cidadeReferencia: 'Quaraí',
    rio: 'Rio Quaraí',
    regiaoHidrografica: 'Uruguai',
    lat: -30.3875,
    lon: -56.4514,
    estacaoOficial: { codigo: '77500000', nome: 'QUARAÍ', municipio: 'QUARAÍ', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 6.5, cotaInundacaoM: 8.0, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P13_URUGUAI_URUGUAIANA',
    ordem: 13,
    baciaCod: 'U070_URUG',
    baciaNome: 'Rio Uruguai',
    cidadeReferencia: 'Uruguaiana',
    rio: 'Rio Uruguai',
    regiaoHidrografica: 'Uruguai',
    baciasCatalogoAlternativas: ['U070', 'U060', 'U050'],
    lat: -29.7547,
    lon: -57.0883,
    estacaoOficial: { codigo: '77150000', nome: 'URUGUAIANA', municipio: 'URUGUAIANA', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 8.5, cotaInundacaoM: 10.0, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P14_SANTA_MARIA_ROSARIO',
    ordem: 14,
    baciaCod: 'U070',
    baciaNome: 'Rio Santa Maria',
    cidadeReferencia: 'Rosário do Sul',
    rio: 'Rio Santa Maria',
    regiaoHidrografica: 'Uruguai',
    lat: -30.2564,
    lon: -54.9147,
    estacaoOficial: { codigo: '76310000', nome: 'ROSÁRIO DO SUL', municipio: 'ROSÁRIO DO SUL', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 6.0, cotaInundacaoM: 7.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P15_IJUI_SAO_LUIZ_GONZAGA',
    ordem: 15,
    baciaCod: 'U090',
    baciaNome: 'Rio Ijuí',
    cidadeReferencia: 'São Luiz Gonzaga',
    rio: 'Rio Ijuí',
    regiaoHidrografica: 'Uruguai',
    lat: -28.4083,
    lon: -54.9608,
    estacaoOficial: { codigo: '75331000', nome: 'UHE PASSO SÃO JOÃO JAMES', municipio: 'ROLADOR', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 6.0, cotaInundacaoM: 7.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P16_LAGOA_MIRIM_JAGUARAO',
    ordem: 16,
    baciaCod: 'L040',
    baciaNome: 'Lagoa Mirim',
    cidadeReferencia: 'Jaguarão',
    rio: 'Rio Jaguarão / Lagoa Mirim',
    regiaoHidrografica: 'Bacias Litorâneas',
    lat: -32.5653,
    lon: -53.3758,
    estacaoOficial: { codigo: '88300040', nome: 'JAGUARÃO', municipio: 'JAGUARÃO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 3.5, cotaInundacaoM: 4.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P17_CAMAQUA_PELOTAS',
    ordem: 17,
    baciaCod: 'L020',
    baciaNome: 'Litoral Médio',
    cidadeReferencia: 'Pelotas',
    rio: 'Rio Camaquã / Canal São Gonçalo',
    regiaoHidrografica: 'Bacias Litorâneas',
    baciasCatalogoAlternativas: ['L030', 'L040'],
    lat: -31.7654,
    lon: -52.3376,
    estacaoOficial: { codigo: '87953000', nome: 'PELOTAS - COLÔNIA Z3', municipio: 'PELOTAS', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 3.5, cotaInundacaoM: 4.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P18_RIO_TURVO_SANTA_ROSA',
    ordem: 18,
    baciaCod: 'U030',
    baciaNome: 'Turvo-Santa Rosa-Santo Cristo',
    cidadeReferencia: 'Santa Rosa',
    rio: 'Rio Turvo',
    regiaoHidrografica: 'Uruguai',
    lat: -27.8708,
    lon: -54.4814,
    estacaoOficial: { codigo: '74690100', nome: 'CGH SANTA ROSA JUSANTE 3', municipio: 'TRÊS DE MAIO', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 5.5, cotaInundacaoM: 7.0, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
  {
    idPonto: 'P19_ALTO_URUGUAI_ERECHIM',
    ordem: 19,
    baciaCod: 'U010',
    baciaNome: 'Alto Uruguai',
    cidadeReferencia: 'Erechim',
    rio: 'Rio Uruguai / Alto Uruguai',
    regiaoHidrografica: 'Uruguai',
    lat: -27.6342,
    lon: -52.2739,
    estacaoOficial: { codigo: '74500000', nome: 'ALTO URUGUAI', municipio: 'TIRADENTES DO SUL', tipo: 'Fluviometrica', escala: 'REGUA_M' },
    limites: { cotaAlertaM: 6.0, cotaInundacaoM: 7.5, maxCotaReguaM: 15.0, idadeMaximaLeituraHoras: 6.0 },
  },
];

let cachedTursoClient: Client | null = null;
let cachedTursoUrl = '';
let cachedTursoToken = '';

function lerJsonEstavel<T>(arquivoPath: string): T | null {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ arquivoPath)) return null;
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ arquivoPath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function carregarPontosReferencia(): PontoReferenciaJson[] {
  const parsed = lerJsonEstavel<EstacoesReferenciaArquivoJson | PontoReferenciaJson[]>(REF_JSON_PATH);
  if (!parsed) return FALLBACK_PONTOS_19;

  const lista = Array.isArray(parsed) ? parsed : parsed?.pontos;
  if (Array.isArray(lista) && lista.length > 0) {
    return [...lista].sort((a, b) => a.ordem - b.ordem);
  }
  return FALLBACK_PONTOS_19;
}

function resolverCaminhoBanco(): string | null {
  const envPath = process.env.SAMH_DB_PATH?.trim();
  if (envPath) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ envPath)) return envPath;
    } catch {
      return null;
    }
  }
  try {
    return fs.existsSync(/*turbopackIgnore: true*/ DEFAULT_DB_PATH) ? DEFAULT_DB_PATH : null;
  } catch {
    return null;
  }
}

function obterClienteTurso(): Client | null {
  const url = process.env.TURSO_DATABASE_URL?.trim() ?? '';
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() ?? '';
  if (!url || !authToken) return null;

  if (!cachedTursoClient || cachedTursoUrl !== url || cachedTursoToken !== authToken) {
    cachedTursoClient = createClient({ url, authToken });
    cachedTursoUrl = url;
    cachedTursoToken = authToken;
  }
  return cachedTursoClient;
}

function carregarCodigosPorBacia(): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  const lista = lerJsonEstavel<BaciaCatalogoJson[]>(CATALOGO_JSON_PATH);
  if (!Array.isArray(lista)) return mapa;

  for (const item of lista) {
    const codBacia = String(item.bacia_cod ?? '').trim();
    if (!codBacia) continue;
    const codigos = Array.isArray(item.codigos_estacao)
      ? item.codigos_estacao.map((c) => String(c).trim()).filter(Boolean)
      : [];
    mapa.set(codBacia, codigos);
  }
  return mapa;
}

function parseDataHoraMs(dataHora: string | null): number | null {
  if (!dataHora) return null;
  const limpo = dataHora.trim().replace(/\.\d+$/, '');
  const temOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(limpo);
  const iso = temOffset ? limpo : `${limpo.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function calcularIdadeHoras(dataHora: string | null): number | null {
  const ts = parseDataHoraMs(dataHora);
  if (ts === null) return null;
  const horas = (Date.now() - ts) / (1000 * 60 * 60);
  if (!Number.isFinite(horas)) return null;
  return Number(Math.max(0, horas).toFixed(2));
}

function cotaNaFaixaRegua(cota: number | null, tetoRegua: number): boolean {
  return cota !== null && Number.isFinite(cota) && cota >= -2.0 && cota <= tetoRegua;
}

function parseJanelaDias(request?: Request): number {
  if (!request) return JANELA_HISTORICO_PADRAO_DIAS;
  try {
    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('days') ?? searchParams.get('janelaDias');
    if (!raw) return JANELA_HISTORICO_PADRAO_DIAS;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return JANELA_HISTORICO_PADRAO_DIAS;
    return Math.min(parsed, JANELA_HISTORICO_MAX_DIAS);
  } catch {
    return JANELA_HISTORICO_PADRAO_DIAS;
  }
}

function normalizarNumeroOpcional(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function agregarLeiturasPorEstacao(rows: LeituraRow[]): MapaEstacoes {
  const resultado = new Map<string, EstacaoPontoDetalhe>();
  const porCodigo = new Map<string, LeituraRow[]>();

  for (const row of rows) {
    const cod = String(row.codigo_estacao ?? '').trim();
    if (!cod) continue;
    const arr = porCodigo.get(cod) ?? [];
    arr.push(row);
    porCodigo.set(cod, arr);
  }

  for (const [cod, arr] of porCodigo.entries()) {
    arr.sort((a, b) => String(b.data_hora ?? '').localeCompare(String(a.data_hora ?? '')));
    const atual = arr[0];
    const anterior = arr[1] ?? null;

    const cotaAtualNum = normalizarNumeroOpcional(atual?.cota_observada);
    const cotaAnteriorNum = normalizarNumeroOpcional(anterior?.cota_observada);
    const idadeHoras = calcularIdadeHoras(atual?.data_hora ?? null);

    resultado.set(cod, {
      codigo: cod,
      cotaObs: cotaAtualNum !== null ? Number(cotaAtualNum.toFixed(2)) : null,
      cotaAnterior: cotaAnteriorNum !== null ? Number(cotaAnteriorNum.toFixed(2)) : null,
      dataHora: atual?.data_hora ?? null,
      chuvaAdotada: normalizarNumeroOpcional(atual?.chuva_adotada),
      vazaoAdotada: normalizarNumeroOpcional(atual?.vazao_adotada),
      idadeLeituraHoras: idadeHoras,
    });
  }

  return resultado;
}

function carregarBetterSqlite3(): BetterSqlite3Constructor | null {
  try {
    const mod = require('better-sqlite3') as
      | BetterSqlite3Constructor
      | { default?: BetterSqlite3Constructor };
    if (typeof mod === 'function') return mod;
    if (mod && typeof mod.default === 'function') return mod.default;
    return null;
  } catch {
    return null;
  }
}

function buscarLeiturasSqlite(dbPath: string, janelaDias: number): MapaEstacoes {
  const Database = carregarBetterSqlite3();
  if (!Database) {
    return new Map<string, EstacaoPontoDetalhe>();
  }

  let db: SqliteDatabaseLike | null = null;
  const corteIso = new Date(Date.now() - janelaDias * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');

  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
    const rows = db
      .prepare(
        `
        SELECT codigo_estacao, cota_observada, data_hora, chuva_adotada, vazao_adotada
        FROM leituras_telemetricas
        WHERE cota_observada IS NOT NULL
          AND data_hora >= ?
        ORDER BY codigo_estacao ASC, data_hora DESC
        `
      )
      .all(corteIso) as LeituraRow[];

    return agregarLeiturasPorEstacao(rows);
  } catch (err) {
    console.warn('[SAMH 19 Pontos] Falha ao consultar SQLite, usando fallback:', err);
    return new Map<string, EstacaoPontoDetalhe>();
  } finally {
    db?.close();
  }
}

async function buscarLeiturasTurso(
  client: Client,
  janelaDias: number
): Promise<MapaEstacoes> {
  const corteIso = new Date(Date.now() - janelaDias * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');

  const res = await client.execute({
    sql: `
      SELECT codigo_estacao, cota_observada, data_hora, chuva_adotada, vazao_adotada
      FROM leituras_telemetricas
      WHERE cota_observada IS NOT NULL
        AND data_hora >= ?
      ORDER BY codigo_estacao ASC, data_hora DESC
    `,
    args: [corteIso],
  });

  const rows: LeituraRow[] = res.rows.map((r) => ({
    codigo_estacao: String(r.codigo_estacao ?? ''),
    cota_observada: normalizarNumeroOpcional(r.cota_observada),
    data_hora: String(r.data_hora ?? ''),
    chuva_adotada: normalizarNumeroOpcional(r.chuva_adotada),
    vazao_adotada: normalizarNumeroOpcional(r.vazao_adotada),
  }));

  return agregarLeiturasPorEstacao(rows);
}

async function buscarUltimasLeituras(
  janelaDias: number
): Promise<MapaEstacoes> {
  const turso = obterClienteTurso();
  if (turso) {
    try {
      return await buscarLeiturasTurso(turso, janelaDias);
    } catch (err) {
      console.warn('[SAMH 19 Pontos] Falha ao consultar Turso, tentando SQLite local:', err);
    }
  }

  const dbPath = resolverCaminhoBanco();
  if (!dbPath) {
    return new Map<string, EstacaoPontoDetalhe>();
  }

  return buscarLeiturasSqlite(dbPath, janelaDias);
}

function selecionarEstacaoDestaqueComFallback(
  ponto: PontoReferenciaJson,
  estacoesVinculadas: EstacaoPontoDetalhe[]
): {
  destaque: EstacaoPontoDetalhe | null;
  comCotaValida: EstacaoPontoDetalhe[];
  statusDados: StatusDadosPonto;
  isStale: boolean;
  idadeLeituraHoras: number | null;
} {
  const tetoRegua = ponto.limites?.maxCotaReguaM ?? MAX_COTA_REGUA_PADRAO_M;
  const maxHoras = ponto.limites?.idadeMaximaLeituraHoras ?? IDADE_MAX_HORAS_PADRAO;
  const codOficial = String(ponto.estacaoOficial?.codigo ?? '').trim();

  const comCotaValida = estacoesVinculadas.filter((e) => cotaNaFaixaRegua(e.cotaObs, tetoRegua));

  const oficial = codOficial
    ? estacoesVinculadas.find((e) => e.codigo === codOficial)
    : undefined;

  const candidata =
    oficial && cotaNaFaixaRegua(oficial.cotaObs, tetoRegua)
      ? oficial
      : comCotaValida[0] ?? null;

  if (!candidata) {
    return {
      destaque: null,
      comCotaValida,
      statusDados: 'no_data',
      isStale: false,
      idadeLeituraHoras: null,
    };
  }

  const idadeHoras = candidata.idadeLeituraHoras ?? calcularIdadeHoras(candidata.dataHora);
  const isStale = idadeHoras === null ? true : idadeHoras > maxHoras;
  const statusDados: StatusDadosPonto = isStale ? 'stale' : 'fresh';

  const anteriorValida = cotaNaFaixaRegua(candidata.cotaAnterior, tetoRegua)
    ? candidata.cotaAnterior
    : null;

  return {
    destaque: {
      ...candidata,
      cotaAnterior: anteriorValida,
      isStale,
      idadeLeituraHoras: idadeHoras,
    },
    comCotaValida,
    statusDados,
    isStale,
    idadeLeituraHoras: idadeHoras,
  };
}

export async function GET(request: Request) {
  try {
    const janelaDias = parseJanelaDias(request);
    const pontosConfig = carregarPontosReferencia();
    const leiturasPorEstacao = await buscarUltimasLeituras(janelaDias);
    const codigosPorBacia = carregarCodigosPorBacia();

    const resposta: PontoReferenciaResposta[] = pontosConfig.map((ponto) => {
      const codOficial = String(ponto.estacaoOficial?.codigo ?? '').trim();
      const codigosCandidatos = new Set<string>();
      if (codOficial) codigosCandidatos.add(codOficial);

      for (const cod of ponto.estacoesPrioritarias ?? []) {
        if (String(cod).trim()) codigosCandidatos.add(String(cod).trim());
      }
      for (const cod of codigosPorBacia.get(ponto.baciaCod) ?? []) {
        codigosCandidatos.add(cod);
      }
      for (const altBacia of ponto.baciasCatalogoAlternativas ?? []) {
        for (const cod of codigosPorBacia.get(altBacia) ?? []) {
          codigosCandidatos.add(cod);
        }
      }

      const estacoesVinculadas: EstacaoPontoDetalhe[] = Array.from(codigosCandidatos).map((cod) => {
        return (
          leiturasPorEstacao.get(cod) ?? {
            codigo: cod,
            cotaObs: null,
            cotaAnterior: null,
            dataHora: null,
            chuvaAdotada: null,
            vazaoAdotada: null,
            isStale: false,
            idadeLeituraHoras: null,
          }
        );
      });

      const { destaque, comCotaValida, statusDados, isStale, idadeLeituraHoras } =
        selecionarEstacaoDestaqueComFallback(ponto, estacoesVinculadas);

      const chuvas = estacoesVinculadas
        .map((e) => e.chuvaAdotada)
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

      return {
        idPonto: ponto.idPonto,
        ordem: ponto.ordem,
        codigo: ponto.idPonto,
        nome: `${ponto.baciaNome} — ${ponto.cidadeReferencia}`,
        cidadeReferencia: ponto.cidadeReferencia,
        rio: ponto.rio,
        subBaciaDnaee: ponto.regiaoHidrografica,
        codSubBacia: ponto.ordem,
        baciaCod: ponto.baciaCod,
        baciaNome: ponto.baciaNome,
        lat: ponto.lat,
        lon: ponto.lon,
        cotaAlerta: ponto.limites.cotaAlertaM,
        cotaInundacao: ponto.limites.cotaInundacaoM,
        cotaObs: destaque?.cotaObs ?? null,
        cotaAnterior: destaque?.cotaAnterior ?? null,
        cotaPrev: null,
        dataHora: destaque?.dataHora ?? null,
        chuvaAdotada: destaque?.chuvaAdotada ?? null,
        vazaoAdotada: destaque?.vazaoAdotada ?? null,
        precipitacaoAcumuladaMm: chuvas.length > 0 ? Number(Math.max(...chuvas).toFixed(1)) : null,
        estacaoDestaqueCodigo: destaque?.codigo ?? (codOficial || null),
        estacoesComDados: comCotaValida.length,
        totalEstacoes: estacoesVinculadas.length,
        statusDados,
        isStale,
        idadeLeituraHoras,
        estacoes: estacoesVinculadas,
      };
    });

    return NextResponse.json(resposta, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err: unknown) {
    const mensagem = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[SAMH 19 PONTOS ROUTE ERRO]:', mensagem);
    return NextResponse.json(
      { error: 'Falha ao montar os 19 pontos de referência do SAMH' },
      { status: 500 }
    );
  }
}
