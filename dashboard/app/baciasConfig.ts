export interface BaciaConfig {
  id: string;
  nome: string;
  rio: string;
  codigoEstacaoANA: string;
  cotaNormal: number;
  cotaAtencao: number;
  cotaAlerta: number;
  cotaInundacao: number;
  lat: number;
  lng: number;
}

export const BACIAS_CRITICAS_RS: BaciaConfig[] = [
  {
    id: 'mucum',
    nome: 'MUÇUM',
    rio: 'Rio Taquari (Cabeceira)',
    codigoEstacaoANA: '86510000',
    cotaNormal: 5.0,
    cotaAtencao: 13.0,
    cotaAlerta: 15.0,
    cotaInundacao: 18.0,
    lat: -29.1678,
    lng: -51.8722,
  },
  {
    id: 'estrela',
    nome: 'ESTRELA / LAJEADO',
    rio: 'Rio Taquari (Vale)',
    codigoEstacaoANA: '86580000',
    cotaNormal: 10.0,
    cotaAtencao: 15.0,
    cotaAlerta: 17.0,
    cotaInundacao: 19.0,
    lat: -29.5019,
    lng: -51.9608,
  },
  {
    id: 'montenegro',
    nome: 'MONTENEGRO',
    rio: 'Rio Caí',
    codigoEstacaoANA: '87170000',
    cotaNormal: 2.0,
    cotaAtencao: 5.0,
    cotaAlerta: 6.0,
    cotaInundacao: 6.0,
    lat: -29.6889,
    lng: -51.4606,
  },
  {
    id: 'sao_leopoldo',
    nome: 'SÃO LEOPOLDO',
    rio: 'Rio dos Sinos',
    codigoEstacaoANA: '87380000',
    cotaNormal: 2.5,
    cotaAtencao: 4.3,
    cotaAlerta: 4.5,
    cotaInundacao: 5.1,
    lat: -29.7608,
    lng: -51.1472,
  },
  {
    id: 'triunfo',
    nome: 'TRIUNFO',
    rio: 'Rio Jacuí',
    codigoEstacaoANA: '87110000',
    cotaNormal: 2.0,
    cotaAtencao: 4.5,
    cotaAlerta: 5.0,
    cotaInundacao: 5.5,
    lat: -29.9406,
    lng: -51.7161,
  },
  {
    id: 'porto_alegre',
    nome: 'PORTO ALEGRE',
    rio: 'Lago Guaíba (Cais Mauá)',
    codigoEstacaoANA: '87270000',
    cotaNormal: 1.5,
    cotaAtencao: 2.5,
    cotaAlerta: 3.0,
    cotaInundacao: 3.6,
    lat: -30.0331,
    lng: -51.2300,
  },
  {
    id: 'santa_maria',
    nome: 'SANTA MARIA (Central)',
    rio: 'Rio Vacacaí / Passo do Verde',
    codigoEstacaoANA: '85880000',
    cotaNormal: 3.0,
    cotaAtencao: 5.5,
    cotaAlerta: 6.5,
    cotaInundacao: 7.5,
    lat: -29.8058,
    lng: -53.8053,
  },
  {
    id: 'uruguaiana',
    nome: 'URUGUAIANA (Fronteira Oeste)',
    rio: 'Rio Uruguai',
    codigoEstacaoANA: '75300000',
    cotaNormal: 4.0,
    cotaAtencao: 7.5,
    cotaAlerta: 8.5,
    cotaInundacao: 9.5,
    lat: -29.7547,
    lng: -57.0883,
  },
  {
    id: 'passo_fundo',
    nome: 'PASSO FUNDO (Norte)',
    rio: 'Rio Passo Fundo',
    codigoEstacaoANA: '74100000',
    cotaNormal: 2.0,
    cotaAtencao: 4.0,
    cotaAlerta: 5.0,
    cotaInundacao: 6.0,
    lat: -28.2612,
    lng: -52.4083,
  },
  {
    id: 'pelotas_rio_grande',
    nome: 'PELOTAS / RIO GRANDE',
    rio: 'Lagoa dos Patos / Rio Camaquã',
    codigoEstacaoANA: '87800000',
    cotaNormal: 0.8,
    cotaAtencao: 1.3,
    cotaAlerta: 1.8,
    cotaInundacao: 2.2,
    lat: -31.7654,
    lng: -52.3376,
  },
  {
    id: 'alegrete',
    nome: 'ALEGRETE',
    rio: 'Rio Ibirapuitã',
    codigoEstacaoANA: '76400000',
    cotaNormal: 3.0,
    cotaAtencao: 7.5,
    cotaAlerta: 9.0,
    cotaInundacao: 9.7,
    lat: -29.7844,
    lng: -55.7919,
  }
];

// --- ADIÇÃO PARA SUPORTAR O COMPONENTE MAPARS E AS PÁGINAS DO DASHBOARD ---

export interface EstacaoData {
  codigo: string;
  nome: string;
  rio: string;
  subBaciaDnaee: string;
  codSubBacia: number;
  cotaObs: number | null;
  cotaPrev: number | null;
  cotaAlerta: number;
  cotaInundacao: number;
  lat: number;
  lon: number;
}

export const ESTACOES: EstacaoData[] = [
  { codigo: '86510000', nome: 'Muçum', rio: 'Rio Taquari / Cabeceira', subBaciaDnaee: 'Rio Taquari', codSubBacia: 86, cotaObs: 2.80, cotaPrev: 2.81, cotaAlerta: 18.00, cotaInundacao: 22.00, lat: -29.0833, lon: -51.8667 },
  { codigo: '86880000', nome: 'Estrela', rio: 'Rio Taquari / Vale', subBaciaDnaee: 'Rio Taquari', codSubBacia: 86, cotaObs: 2.20, cotaPrev: 2.21, cotaAlerta: 17.00, cotaInundacao: 19.00, lat: -29.5000, lon: -51.9667 },
  { codigo: '87170000', nome: 'Montenegro', rio: 'Rio Caí', subBaciaDnaee: 'Lagoa dos Patos', codSubBacia: 87, cotaObs: 1.80, cotaPrev: 1.81, cotaAlerta: 5.00, cotaInundacao: 6.00, lat: -29.6833, lon: -51.4667 },
  { codigo: '87382000', nome: 'São Leopoldo', rio: 'Rio dos Sinos', subBaciaDnaee: 'Lagoa dos Patos', codSubBacia: 87, cotaObs: 1.90, cotaPrev: 1.91, cotaAlerta: 4.50, cotaInundacao: 5.10, lat: -29.7600, lon: -51.1467 },
  { codigo: '87010000', nome: 'Triunfo', rio: 'Rio Jacuí', subBaciaDnaee: 'Rio Jacuí', codSubBacia: 85, cotaObs: 2.10, cotaPrev: 2.11, cotaAlerta: 4.50, cotaInundacao: 5.50, lat: -29.9333, lon: -51.7167 },
  { codigo: '87450000', nome: 'Porto Alegre', rio: 'Guaíba', subBaciaDnaee: 'Lagoa dos Patos', codSubBacia: 87, cotaObs: 1.45, cotaPrev: 1.46, cotaAlerta: 3.00, cotaInundacao: 3.60, lat: -30.0346, lon: -51.2177 },
  { codigo: '85200000', nome: 'Santa Maria', rio: 'Rio Vacacaí-Mirim', subBaciaDnaee: 'Rio Jacuí', codSubBacia: 85, cotaObs: 2.30, cotaPrev: 2.31, cotaAlerta: 5.50, cotaInundacao: 6.50, lat: -29.6842, lon: -53.8069 },
  { codigo: '87200000', nome: 'Uruguaiana', rio: 'Rio Uruguay', subBaciaDnaee: 'Rio Pelotas', codSubBacia: 70, cotaObs: 3.20, cotaPrev: 3.21, cotaAlerta: 8.50, cotaInundacao: 10.00, lat: -29.7547, lon: -57.0883 },
  { codigo: '85450000', nome: 'Passo Fundo', rio: 'Rio Passo Fundo', subBaciaDnaee: 'Rios Uruguai, Chapecó e Outros', codSubBacia: 73, cotaObs: 1.50, cotaPrev: 1.51, cotaAlerta: 4.00, cotaInundacao: 5.00, lat: -28.2612, lon: -52.4083 },
  { codigo: '87500000', nome: 'Pelotas', rio: 'Canal de São Gonçalo', subBaciaDnaee: 'Lagoa dos Patos', codSubBacia: 87, cotaObs: 0.90, cotaPrev: 0.91, cotaAlerta: 3.00, cotaInundacao: 3.50, lat: -31.7654, lon: -52.3376 },
  { codigo: '87100000', nome: 'Alegrete', rio: 'Rio Ibirapuitã', subBaciaDnaee: 'Rios Uruguai, Ibicuí e Outros', codSubBacia: 76, cotaObs: 2.70, cotaPrev: 2.71, cotaAlerta: 8.50, cotaInundacao: 9.70, lat: -29.7839, lon: -55.7919 },
];