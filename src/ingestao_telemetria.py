from __future__ import annotations

import argparse
import json
import logging
import os
import random
import signal
import sqlite3
import subprocess
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

import requests
import urllib3
from requests.adapters import HTTPAdapter
from urllib3.util import ssl_
from urllib3.util.retry import Retry

# ---------------------------------------------------------------------------
# Logging & Configuração
# ---------------------------------------------------------------------------
PASTA_RAIZ = os.path.dirname(os.path.abspath(__file__))
PROJETO_RAIZ = os.path.abspath(os.path.join(PASTA_RAIZ, ".."))


def carregar_env() -> None:
    for caminho in (
        os.path.join(PROJETO_RAIZ, ".env"),
        os.path.join(PASTA_RAIZ, ".env"),
    ):
        if os.path.isfile(caminho):
            with open(caminho, encoding="utf-8-sig") as f:
                for linha in f:
                    linha = linha.strip()
                    if linha and not linha.startswith("#") and "=" in linha:
                        chave, valor = linha.split("=", 1)
                        os.environ.setdefault(chave.strip(), valor.strip().strip("\"'"))
            return


carregar_env()

DB_PATH = os.getenv("SAMH_DB_PATH") or os.path.join(PROJETO_RAIZ, "data", "samh_data.db")
ESTACOES_REF_PATH = os.path.join(PROJETO_RAIZ, "data", "estacoes_referencia.json")
CATALOGO_BACIAS_PATH = os.path.join(PROJETO_RAIZ, "data", "samh_25_bacias_estacoes_rs.json")
PASTA_DADOS = os.path.dirname(os.path.abspath(DB_PATH))
PID_PATH = os.getenv("SAMH_INGESTAO_PID_PATH") or os.path.join(PASTA_DADOS, "ingestao_daemon.pid")
DAEMON_LOG_PATH = os.getenv("SAMH_INGESTAO_LOG_PATH") or os.path.join(PASTA_DADOS, "ingestao_daemon.log")

TURSO_DATABASE_URL = os.getenv("TURSO_DATABASE_URL", "").strip()
TURSO_AUTH_TOKEN = os.getenv("TURSO_AUTH_TOKEN", "").strip()
TURSO_ATIVO = bool(TURSO_DATABASE_URL and TURSO_AUTH_TOKEN)

LOG_LEVEL_NAME = os.getenv("ANA_LOG_LEVEL", "INFO").upper()
LOG_LEVEL = getattr(logging, LOG_LEVEL_NAME, logging.INFO)

handlers: list[logging.Handler] = [logging.StreamHandler()]
if os.getenv("ANA_LOG_FILE", "true").lower() not in ("0", "false", "no", "nao"):
    os.makedirs(os.path.dirname(os.path.abspath(DAEMON_LOG_PATH)), exist_ok=True)
    handlers.append(logging.FileHandler(DAEMON_LOG_PATH, encoding="utf-8"))

logging.basicConfig(
    level=LOG_LEVEL,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=handlers,
    force=True,
)
log = logging.getLogger("samh.ingestao")

BASE_URL = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas"
AUTH_ENDPOINT = f"{BASE_URL}/OAUth/v1"
SERIE_ENDPOINT = f"{BASE_URL}/HidroinfoanaSerieTelemetricaAdotada/v1"

ANA_IDENTIFICADOR = os.getenv("ANA_IDENTIFICADOR", "").strip()
ANA_SENHA = os.getenv("ANA_SENHA", "").strip()

VERIFY_SSL = os.getenv("ANA_VERIFY_SSL", "true").lower() != "false"
if not VERIFY_SSL:
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

TIPO_FILTRO_DATA = os.getenv("ANA_TIPO_FILTRO", "DATA_ULTIMA_ATUALIZACAO")
RANGE_BUSCA = os.getenv("ANA_RANGE", "HORA_24")
INTERVALO_CICLO_S = int(os.getenv("ANA_INTERVALO_S", "600"))
PAUSA_ENTRE_ESTACOES_S = float(os.getenv("ANA_PAUSA_S", "1.5"))
DIAS_FALLBACK_HISTORICO = int(os.getenv("ANA_DIAS_FALLBACK", "3"))
ANA_MAX_COTA_M = float(os.getenv("ANA_MAX_COTA_M", "45.0"))
ANA_AUTH_TIMEOUT_S = float(os.getenv("ANA_AUTH_TIMEOUT_S", "45.0"))
ANA_AUTH_RETRIES = int(os.getenv("ANA_AUTH_RETRIES", "3"))
ANA_AUTH_RETRY_BASE_S = float(os.getenv("ANA_AUTH_RETRY_BASE_S", "8.0"))
ANA_SERIE_TIMEOUT_S = float(os.getenv("ANA_SERIE_TIMEOUT_S", "60.0"))
INCLUIR_CATALOGO_BACIAS = os.getenv("SAMH_INCLUIR_CATALOGO_BACIAS", "false").lower() == "true"
RUN_ONCE_ENV = os.getenv("ANA_RUN_ONCE", "false").lower() in ("1", "true", "yes", "sim")
DAEMON_ENV = os.getenv("ANA_DAEMON", "false").lower() in ("1", "true", "yes", "sim")
VALIDADE_TOKEN_MIN = 50

ESTACOES_FALLBACK: tuple[dict[str, Any], ...] = (
    {"codigo": "86510000", "nome": "MUÇUM", "bacia_cod": "G040", "bacia_nome": "Taquari-Antas", "regiao_hidrografica": "Guaíba", "max_cota_m": 33.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "86879300", "nome": "ESTRELA", "bacia_cod": "G040", "bacia_nome": "Taquari-Antas", "regiao_hidrografica": "Guaíba", "max_cota_m": 28.5, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87271100", "nome": "MONTENEGRO", "bacia_cod": "G030", "bacia_nome": "Caí", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87382000", "nome": "SÃO LEOPOLDO", "bacia_cod": "G020", "bacia_nome": "Sinos", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87406000", "nome": "ALBATROZ", "bacia_cod": "G010", "bacia_nome": "Gravataí", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "85290000", "nome": "UHE JACUÍ ARROIO LAJEADO PELADO", "bacia_cod": "G050", "bacia_nome": "Alto Jacuí", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87010000", "nome": "TRIUNFO", "bacia_cod": "G070", "bacia_nome": "Baixo Jacuí", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87450004", "nome": "CAIS MAUÁ C6", "bacia_cod": "G080", "bacia_nome": "Guaíba", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "76115400", "nome": "PCH SALTO DO GUASSUPI MONTANTE", "bacia_cod": "G060", "bacia_nome": "Vacacaí-Vacacaí Mirim", "regiao_hidrografica": "Guaíba", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "85820000", "nome": "SANTA CRUZ DO SUL", "bacia_cod": "G090", "bacia_nome": "Pardo", "regiao_hidrografica": "Guaíba", "max_cota_m": 45.0, "escala": "ALTITUDE_M", "oficial_19": True},
    {"codigo": "76750000", "nome": "ALEGRETE", "bacia_cod": "U050", "bacia_nome": "Ibicuí", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "77500000", "nome": "QUARAÍ", "bacia_cod": "U060", "bacia_nome": "Quaraí", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "77150000", "nome": "URUGUAIANA", "bacia_cod": "U070", "bacia_nome": "Rio Uruguai", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "76310000", "nome": "ROSÁRIO DO SUL", "bacia_cod": "U070", "bacia_nome": "Rio Santa Maria", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "75331000", "nome": "UHE PASSO SÃO JOÃO JAMES", "bacia_cod": "U090", "bacia_nome": "Rio Ijuí", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "88300040", "nome": "JAGUARÃO", "bacia_cod": "L040", "bacia_nome": "Lagoa Mirim", "regiao_hidrografica": "Bacias Litorâneas", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "87953000", "nome": "PELOTAS - COLÔNIA Z3", "bacia_cod": "L020", "bacia_nome": "Litoral Médio", "regiao_hidrografica": "Bacias Litorâneas", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "74690100", "nome": "CGH SANTA ROSA JUSANTE 3", "bacia_cod": "U030", "bacia_nome": "Turvo-Santa Rosa-Santo Cristo", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
    {"codigo": "74500000", "nome": "ALTO URUGUAI", "bacia_cod": "U010", "bacia_nome": "Alto Uruguai", "regiao_hidrografica": "Uruguai", "max_cota_m": 15.0, "escala": "REGUA_M", "oficial_19": True},
)


def carregar_estacoes_referencia(
    caminho_ref: str = ESTACOES_REF_PATH,
    caminho_catalogo: str = CATALOGO_BACIAS_PATH,
) -> list[dict[str, Any]]:
    estacoes: list[dict[str, Any]] = []
    vistos: set[str] = set()
    bacias_ativas: set[str] = set()

    def _adicionar_estacao(
        cod_raw: Any,
        nome_raw: Any,
        bacia_cod: str,
        bacia_nome: str,
        regiao: str,
        max_cota: float,
        escala_raw: Any,
        oficial_19: bool,
    ) -> None:
        cod = str(cod_raw or "").strip()
        if not cod or cod in vistos:
            return
        vistos.add(cod)
        if bacia_cod:
            bacias_ativas.add(bacia_cod)

        escala = str(escala_raw or "REGUA_M").strip().upper()
        if escala == "ALTITUDE_M" and max_cota < 200.0:
            max_cota = 1000.0

        estacoes.append({
            "codigo": cod,
            "nome": str(nome_raw or f"Estação {cod}").strip(),
            "bacia_cod": bacia_cod,
            "bacia_nome": bacia_nome,
            "regiao_hidrografica": regiao,
            "max_cota_m": max_cota,
            "escala": escala,
            "oficial_19": oficial_19,
        })

    if os.path.exists(caminho_ref):
        with open(caminho_ref, "r", encoding="utf-8") as f:
            payload = json.load(f)

        itens_ref = payload.get("pontos", []) if isinstance(payload, dict) else payload
        if isinstance(itens_ref, list):
            itens_ordenados = sorted(
                enumerate(itens_ref),
                key=lambda par: par[1].get("ordem", par[0]) if isinstance(par[1], dict) else par[0],
            )
            for idx, item in itens_ordenados:

                if not isinstance(item, dict):
                    continue

                bacia_cod = str(item.get("baciaCod") or item.get("bacia_cod") or "").strip()
                bacia_nome = str(item.get("baciaNome") or item.get("bacia_nome") or "").strip()
                regiao = str(
                    item.get("regiaoHidrografica") or item.get("regiao_hidrografica") or ""
                ).strip()

                limites = item.get("limites") or {}
                max_cota_raw = limites.get("maxCotaReguaM", item.get("max_cota_m"))
                try:
                    max_cota = float(max_cota_raw) if max_cota_raw is not None else ANA_MAX_COTA_M
                except (TypeError, ValueError):
                    max_cota = ANA_MAX_COTA_M

                # 1) Estação oficial (ou entrada plana da planilha)
                oficial = item.get("estacaoOficial") if isinstance(item.get("estacaoOficial"), dict) else item
                _adicionar_estacao(
                    cod_raw=oficial.get("codigo") or item.get("codigo"),
                    nome_raw=oficial.get("nome") or item.get("nome"),
                    bacia_cod=bacia_cod,
                    bacia_nome=bacia_nome,
                    regiao=regiao,
                    max_cota=max_cota,
                    escala_raw=oficial.get("escala") or item.get("escala"),
                    oficial_19=bool(item.get("oficial_19", True)),
                )

                # 2) Estações vinculadas ao ponto (ex.: pares ANA/DCRS ou SEMA-RS)
                for chave_lista in ("estacoes", "vinculadas"):
                    sublista = item.get(chave_lista)
                    if not isinstance(sublista, list):
                        continue
                    for sub in sublista:
                        if not isinstance(sub, dict):
                            continue
                        _adicionar_estacao(
                            cod_raw=sub.get("codigo"),
                            nome_raw=sub.get("nome") or item.get("nome"),
                            bacia_cod=bacia_cod,
                            bacia_nome=bacia_nome,
                            regiao=regiao,
                            max_cota=max_cota,
                            escala_raw=sub.get("escala") or oficial.get("escala") or item.get("escala"),
                            oficial_19=False,
                        )

        log.info(
            "Carregadas %d estações de referência a partir de %s",
            len(estacoes),
            caminho_ref,
        )
    else:
        log.warning("Arquivo %s não encontrado; usando lista fallback.", caminho_ref)
        for item in ESTACOES_FALLBACK:
            _adicionar_estacao(
                cod_raw=item.get("codigo"),
                nome_raw=item.get("nome"),
                bacia_cod=str(item.get("bacia_cod") or "").strip(),
                bacia_nome=str(item.get("bacia_nome") or "").strip(),
                regiao=str(item.get("regiao_hidrografica") or "").strip(),
                max_cota=float(item.get("max_cota_m") or ANA_MAX_COTA_M),
                escala_raw=item.get("escala"),
                oficial_19=bool(item.get("oficial_19", True)),
            )

    if INCLUIR_CATALOGO_BACIAS and os.path.exists(caminho_catalogo):
        with open(caminho_catalogo, "r", encoding="utf-8") as f:
            bacias = json.load(f)
        if isinstance(bacias, list):
            for bacia in bacias:
                bacia_cod = str(bacia.get("bacia_cod", "")).strip()
                if bacias_ativas and bacia_cod not in bacias_ativas:
                    continue
                for cod_raw in bacia.get("codigos_estacao", []):
                    _adicionar_estacao(
                        cod_raw=cod_raw,
                        nome_raw=f"Estação {str(cod_raw).strip()}",
                        bacia_cod=bacia_cod,
                        bacia_nome=str(bacia.get("bacia_nome", "")).strip(),
                        regiao=str(bacia.get("regiao_hidrografica", "")).strip(),
                        max_cota=ANA_MAX_COTA_M,
                        escala_raw="REGUA_M",
                        oficial_19=False,
                    )

    estacoes.sort(key=lambda item: (0 if item.get("oficial_19") else 1, item["codigo"]))
    return estacoes



class TokenExpiradoError(Exception):
    """Indica token rejeitado pela API (HTTP 401)."""


@dataclass(frozen=True)
class LeituraTelemetrica:
    codigo_estacao: str
    nome_estacao: str
    cota_observada: float | None
    data_hora: str
    chuva_adotada: float | None = None
    vazao_adotada: float | None = None
    escala: str = "REGUA_M"


@dataclass
class EstadoAuth:
    token: str | None = None
    expira_em: datetime | None = None
    falhas_consecutivas: int = 0
    proxima_tentativa: datetime = datetime.min


# ---------------------------------------------------------------------------
# HTTP / TLS
# ---------------------------------------------------------------------------
class AnaSslAdapter(HTTPAdapter):
    """Configura contexto TLS compatível com o gateway da ANA."""

    def init_poolmanager(self, *args: Any, **kwargs: Any) -> None:
        context = ssl_.create_urllib3_context()
        context.set_ciphers("DEFAULT@SECLEVEL=1")
        if not VERIFY_SSL:
            context.check_hostname = False
        kwargs["ssl_context"] = context
        return super().init_poolmanager(*args, **kwargs)


def criar_sessao(com_retry: bool, total_retries: int = 2, backoff_factor: float = 2.0) -> requests.Session:
    session = requests.Session()
    retry = None
    if com_retry:
        retry = Retry(
            total=total_retries,
            backoff_factor=backoff_factor,
            status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods=("GET",),
            respect_retry_after_header=True,
            raise_on_status=False,
        )
    session.mount("https://", AnaSslAdapter(max_retries=retry or 0))
    session.verify = VERIFY_SSL
    session.headers.update({
        "User-Agent": "samh-ingestao/2.10",
        "Accept": "*/*",
    })
    return session


sessao_auth = criar_sessao(com_retry=True, total_retries=1, backoff_factor=1.5)
sessao_dados = criar_sessao(com_retry=True, total_retries=3, backoff_factor=2.5)
estado_auth = EstadoAuth()


# ---------------------------------------------------------------------------
# Autenticação com cache, retry com timeout+jitter e backoff
# ---------------------------------------------------------------------------
def invalidar_token() -> None:
    estado_auth.token = None
    estado_auth.expira_em = None


def obter_token() -> str | None:
    if not ANA_IDENTIFICADOR or not ANA_SENHA:
        log.error("Defina ANA_IDENTIFICADOR e ANA_SENHA no ambiente ou no arquivo .env.")
        return None

    agora = datetime.now()
    if estado_auth.token and estado_auth.expira_em and agora < estado_auth.expira_em:
        return estado_auth.token

    if agora < estado_auth.proxima_tentativa:
        restante = int((estado_auth.proxima_tentativa - agora).total_seconds())
        log.warning("Autenticação em backoff. Próxima tentativa em ~%ss.", restante)
        return None

    tentativas = max(1, ANA_AUTH_RETRIES)
    ultimo_erro = ""

    for tentativa in range(1, tentativas + 1):
        try:
            resp = sessao_auth.get(
                AUTH_ENDPOINT,
                headers={
                    "Identificador": ANA_IDENTIFICADOR,
                    "Senha": ANA_SENHA,
                },
                timeout=ANA_AUTH_TIMEOUT_S,
            )
            if resp.status_code == 200:
                payload = resp.json()
                items = payload.get("items") if isinstance(payload, dict) else {}
                token = (items or {}).get("tokenautenticacao")
                if token:
                    estado_auth.token = str(token).strip()
                    estado_auth.expira_em = datetime.now() + timedelta(minutes=VALIDADE_TOKEN_MIN)
                    estado_auth.falhas_consecutivas = 0
                    estado_auth.proxima_tentativa = datetime.min
                    log.info("Token obtido (válido até ~%s).", estado_auth.expira_em.strftime("%H:%M"))
                    return estado_auth.token
                ultimo_erro = f"HTTP 200 sem tokenautenticacao: {str(payload)[:180]}"
                log.error(ultimo_erro)
                break

            ultimo_erro = f"HTTP {resp.status_code}"
            log.warning(
                "Auth tentativa %d/%d falhou: HTTP %s - %s",
                tentativa,
                tentativas,
                resp.status_code,
                resp.text[:160].replace("\n", " "),
            )
            if resp.status_code in (400, 401, 403):
                break
        except Exception as exc:
            ultimo_erro = str(exc)
            log.warning("Auth tentativa %d/%d exceção: %s", tentativa, tentativas, exc)

        if tentativa < tentativas:
            espera = ANA_AUTH_RETRY_BASE_S * (2 ** (tentativa - 1)) + random.uniform(0.5, 3.0)
            log.info("Aguardando %.1fs para nova tentativa de auth na ANA...", espera)
            time.sleep(espera)

    estado_auth.falhas_consecutivas += 1
    minutos_espera = min(2 ** estado_auth.falhas_consecutivas, 15)
    estado_auth.proxima_tentativa = datetime.now() + timedelta(minutes=minutos_espera)
    log.error("Falha definitiva na auth após %d tentativa(s) (%s).", tentativas, ultimo_erro)
    log.warning("Backoff de autenticação ativado por %d min.", minutos_espera)
    return None


# ---------------------------------------------------------------------------
# Persistência Híbrida (SQLite Local + Turso/libSQL HTTP)
# ---------------------------------------------------------------------------
def _turso_pipeline_url() -> str:
    base = TURSO_DATABASE_URL.replace("libsql://", "https://").rstrip("/")
    return f"{base}/v2/pipeline"


def _turso_exec(statements: list[tuple[str, list[Any]]]) -> list[dict[str, Any]]:
    requests_payload: list[dict[str, Any]] = []
    for sql, params in statements:
        stmt: dict[str, Any] = {"sql": sql}
        if params:
            args: list[dict[str, Any]] = []
            for p in params:
                if p is None:
                    args.append({"type": "null"})
                elif isinstance(p, bool):
                    args.append({"type": "integer", "value": str(int(p))})
                elif isinstance(p, int):
                    args.append({"type": "integer", "value": str(p)})
                elif isinstance(p, float):
                    args.append({"type": "float", "value": p})
                else:
                    args.append({"type": "text", "value": str(p)})
            stmt["args"] = args
        requests_payload.append({"type": "execute", "stmt": stmt})
    requests_payload.append({"type": "close"})

    req = urllib.request.Request(
        _turso_pipeline_url(),
        data=json.dumps({"requests": requests_payload}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {TURSO_AUTH_TOKEN}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=35) as resp:
        body = resp.read().decode("utf-8")
        if resp.status >= 400:
            raise RuntimeError(f"Turso HTTP {resp.status}: {body[:240]}")
        data = json.loads(body)

    results = data.get("results", [])
    for item in results:
        if item.get("type") == "error":
            err = item.get("error", {})
            raise RuntimeError(f"Turso SQL error: {err.get('message', err)}")
    return results


def _conectar_sqlite(db_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, timeout=30.0)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA busy_timeout=5000")
    return conn


def inicializar_banco(db_path: str = DB_PATH) -> None:
    ddl_table = """
        CREATE TABLE IF NOT EXISTS leituras_telemetricas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            codigo_estacao TEXT NOT NULL,
            nome_estacao TEXT NOT NULL,
            cota_observada REAL,
            data_hora TEXT NOT NULL,
            chuva_adotada REAL,
            vazao_adotada REAL,
            UNIQUE(codigo_estacao, data_hora)
        )
    """
    ddl_index = """
        CREATE INDEX IF NOT EXISTS idx_leituras_estacao_data
        ON leituras_telemetricas (codigo_estacao, data_hora DESC)
    """

    if TURSO_ATIVO:
        _turso_exec([(ddl_table, []), (ddl_index, [])])
        log.info("Persistência remota Turso ativa para leituras_telemetricas.")
        return

    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    with _conectar_sqlite(db_path) as conn:
        conn.execute(ddl_table)
        colunas_existentes = {
            row[1] for row in conn.execute("PRAGMA table_info(leituras_telemetricas)").fetchall()
        }
        if "chuva_adotada" not in colunas_existentes:
            conn.execute("ALTER TABLE leituras_telemetricas ADD COLUMN chuva_adotada REAL")
        if "vazao_adotada" not in colunas_existentes:
            conn.execute("ALTER TABLE leituras_telemetricas ADD COLUMN vazao_adotada REAL")
        conn.execute(ddl_index)
        conn.commit()


def salvar_leituras(leituras: list[LeituraTelemetrica], db_path: str = DB_PATH) -> int:
    if not leituras:
        return 0

    sql_insert = """
        INSERT OR IGNORE INTO leituras_telemetricas
            (codigo_estacao, nome_estacao, cota_observada, data_hora, chuva_adotada, vazao_adotada)
        VALUES (?, ?, ?, ?, ?, ?)
    """
    linhas = [
        (
            item.codigo_estacao,
            item.nome_estacao,
            item.cota_observada,
            item.data_hora,
            item.chuva_adotada,
            item.vazao_adotada,
        )
        for item in leituras
    ]

    if TURSO_ATIVO:
        tamanho_lote = 100
        inseridas = 0
        for i in range(0, len(linhas), tamanho_lote):
            lote = linhas[i : i + tamanho_lote]
            res = _turso_exec([(sql_insert, list(params)) for params in lote])
            for r in res:
                if r.get("type") == "ok":
                    exec_res = r.get("response", {}).get("result", {})
                    inseridas += int(exec_res.get("affected_row_count", 0) or 0)
        return inseridas

    with _conectar_sqlite(db_path) as conn:
        antes = conn.total_changes
        conn.executemany(sql_insert, linhas)
        conn.commit()
        return conn.total_changes - antes


# ---------------------------------------------------------------------------
# Coleta e Parsing
# ---------------------------------------------------------------------------
def _parse_opcional_float(valor: Any, status: Any) -> float | None:
    if str(status) == "2" or valor in (None, ""):
        return None
    try:
        return round(float(valor), 3)
    except (TypeError, ValueError):
        return None


def _consultar_serie(
    token: str,
    codigo: str,
    data_busca: str,
    range_busca: str,
) -> list[dict[str, Any]]:
    params = {
        "Código da Estação": int(codigo),
        "Tipo Filtro Data": TIPO_FILTRO_DATA,
        "Data de Busca (yyyy-MM-dd)": data_busca,
        "Range Intervalo de busca": range_busca,
    }
    resp = sessao_dados.get(
        SERIE_ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        params=params,
        timeout=ANA_SERIE_TIMEOUT_S,
    )
    if resp.status_code == 401:
        raise TokenExpiradoError("Token expirado ou inválido na consulta de série.")
    if resp.status_code != 200:
        log.warning(
            "Estação %s (%s | %s): HTTP %s - %s",
            codigo,
            data_busca,
            range_busca,
            resp.status_code,
            resp.text[:200],
        )
        return []

    try:
        payload = resp.json()
    except ValueError:
        log.warning(
            "Estação %s (%s | %s): resposta não-JSON: %s",
            codigo,
            data_busca,
            range_busca,
            resp.text[:160],
        )
        return []

    itens = payload.get("items") if isinstance(payload, dict) else payload
    return [i for i in itens if isinstance(i, dict)] if isinstance(itens, list) else []


def _ranges_fallback(range_principal: str) -> list[str]:
    candidatos = [range_principal, "HORA_24", "HORA_6"]
    ordenados: list[str] = []
    for r in candidatos:
        if r and r not in ordenados:
            ordenados.append(r)
    return ordenados


def buscar_itens_estacao(
    token: str,
    codigo: str,
    incluir_historico_retroativo: bool = False,
) -> tuple[list[dict[str, Any]], str]:
    hoje = datetime.now().date()
    datas_prioritarias = [
        hoje.strftime("%Y-%m-%d"),
        (hoje - timedelta(days=1)).strftime("%Y-%m-%d"),
    ]

    for data_str in datas_prioritarias:
        for r_atual in _ranges_fallback(RANGE_BUSCA):
            itens = _consultar_serie(token, codigo, data_str, r_atual)
            if itens:
                return itens, f"{data_str}/{r_atual}"

    if incluir_historico_retroativo and DIAS_FALLBACK_HISTORICO >= 2:
        for offset in range(2, DIAS_FALLBACK_HISTORICO + 1):
            data_hist = (hoje - timedelta(days=offset)).strftime("%Y-%m-%d")
            itens_hist = _consultar_serie(token, codigo, data_hist, "HORA_24")
            if itens_hist:
                return itens_hist, f"{data_hist}/HORA_24(retro)"

    return [], f"{datas_prioritarias[0]}/{RANGE_BUSCA}"


def parsear_leituras(
    itens: list[dict[str, Any]],
    codigo_estacao: str,
    nome_estacao: str,
    max_cota_estacao: float | None = None,
    escala: str = "REGUA_M",
) -> list[LeituraTelemetrica]:
    leituras: list[LeituraTelemetrica] = []
    escala_norm = (escala or "REGUA_M").strip().upper()

    if escala_norm == "ALTITUDE_M":
        max_cota = float(max_cota_estacao) if max_cota_estacao is not None else 1000.0
    elif max_cota_estacao is not None:
        max_cota = float(max_cota_estacao)
    else:
        max_cota_env = os.getenv("ANA_MAX_COTA_M", "").strip()
        try:
            max_cota = float(max_cota_env) if max_cota_env else ANA_MAX_COTA_M
        except ValueError:
            max_cota = ANA_MAX_COTA_M

    for item in itens:
        data_hora = item.get("Data_Hora_Medicao")
        if not data_hora:
            continue

        chuva = _parse_opcional_float(item.get("Chuva_Adotada"), item.get("Chuva_Adotada_Status"))
        vazao = _parse_opcional_float(item.get("Vazao_Adotada"), item.get("Vazao_Adotada_Status"))

        cota_raw = item.get("Cota_Adotada")
        status_cota = str(item.get("Cota_Adotada_Status", "0"))
        cota_metros: float | None = None

        if cota_raw not in (None, "") and status_cota != "2":
            try:
                candidata = round(float(cota_raw) / 100.0, 3)
                if -2.0 <= candidata <= max_cota:
                    cota_metros = candidata
                else:
                    log.debug(
                        "Estação %s (%s): cota fora do limite (%.3f m, teto=%.1f m, escala=%s) em %s",
                        nome_estacao,
                        codigo_estacao,
                        candidata,
                        max_cota,
                        escala_norm,
                        data_hora,
                    )
            except (TypeError, ValueError):
                cota_metros = None

        if cota_metros is None and escala_norm != "SEM_COTA_CHUVA":
            continue
        if cota_metros is None and chuva is None and vazao is None:
            continue

        leituras.append(
            LeituraTelemetrica(
                codigo_estacao=codigo_estacao,
                nome_estacao=nome_estacao,
                cota_observada=cota_metros,
                data_hora=str(data_hora).strip(),
                chuva_adotada=chuva,
                vazao_adotada=vazao,
                escala=escala_norm,
            )
        )
    return leituras


# ---------------------------------------------------------------------------
# Controle de Daemon em Background
# ---------------------------------------------------------------------------
def _pid_esta_ativo(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        try:
            proc = subprocess.run(
                ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"],
                capture_output=True,
                text=True,
                check=False,
            )
            return f'"{pid}"' in proc.stdout
        except Exception:
            return False
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def _ler_pid_ativo() -> int | None:
    if not os.path.isfile(PID_PATH):
        return None
    try:
        with open(PID_PATH, encoding="utf-8") as f:
            pid = int(f.read().strip())
        if _pid_esta_ativo(pid):
            return pid
    except (ValueError, OSError):
        pass
    try:
        os.remove(PID_PATH)
    except OSError:
        pass
    return None


def _registrar_pid_atual() -> None:
    os.makedirs(os.path.dirname(os.path.abspath(PID_PATH)), exist_ok=True)
    with open(PID_PATH, "w", encoding="utf-8") as f:
        f.write(str(os.getpid()))


def _limpar_pid_atual() -> None:
    try:
        if os.path.isfile(PID_PATH):
            with open(PID_PATH, encoding="utf-8") as f:
                if f.read().strip() == str(os.getpid()):
                    os.remove(PID_PATH)
    except OSError:
        pass


def iniciar_daemon_background() -> None:
    pid_existente = _ler_pid_ativo()
    if pid_existente:
        log.info(
            "Daemon de ingestão já está rodando em background (PID %d). Log: %s",
            pid_existente,
            DAEMON_LOG_PATH,
        )
        return

    os.makedirs(os.path.dirname(os.path.abspath(DAEMON_LOG_PATH)), exist_ok=True)
    env = os.environ.copy()
    env["ANA_RUN_ONCE"] = "false"
    env["ANA_DAEMON"] = "false"
    env["ANA_LOG_FILE"] = "true"

    comando = [sys.executable, os.path.abspath(__file__)]
    kwargs: dict[str, Any] = {
        "cwd": PROJETO_RAIZ,
        "env": env,
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
    }

    if os.name == "nt":
        kwargs["creationflags"] = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        kwargs["start_new_session"] = True

    subprocess.Popen(comando, **kwargs)
    log.info("Daemon de ingestão iniciado em background. Log: %s", DAEMON_LOG_PATH)


def mostrar_status_daemon() -> None:
    pid = _ler_pid_ativo()
    if pid:
        print(f"ATIVO | PID={pid} | LOG={DAEMON_LOG_PATH} | DB={DB_PATH}")
    else:
        print(f"PARADO | LOG={DAEMON_LOG_PATH} | DB={DB_PATH}")


def parar_daemon() -> None:
    pid = _ler_pid_ativo()
    if not pid:
        print("Nenhum daemon de ingestão ativo.")
        return
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], check=False, capture_output=True)
        else:
            os.kill(pid, signal.SIGTERM)
        print(f"Daemon (PID {pid}) encerrado.")
    finally:
        try:
            if os.path.isfile(PID_PATH):
                os.remove(PID_PATH)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Orquestração do Ciclo
# ---------------------------------------------------------------------------
def executar_ciclo() -> bool:
    log.info(
        "Iniciando ciclo de ingestão (range padrão: %s | max_cota_fallback: %.1fm)",
        RANGE_BUSCA,
        ANA_MAX_COTA_M,
    )
    token = obter_token()
    if not token:
        log.warning("Sem token da ANA neste ciclo; mantendo último estado válido no banco.")
        return False

    estacoes_config = carregar_estacoes_referencia()
    estacoes_com_dados = 0
    estacoes_sem_cota = 0

    for estacao in estacoes_config:
        codigo = estacao["codigo"]
        nome = estacao["nome"]
        max_cota_estacao = estacao.get("max_cota_m")
        escala = estacao.get("escala", "REGUA_M")
        try:
            itens, contexto = buscar_itens_estacao(token, codigo, incluir_historico_retroativo=False)
            leituras = parsear_leituras(
                itens,
                codigo,
                nome,
                max_cota_estacao=max_cota_estacao,
                escala=escala,
            )

            if not leituras:
                itens_retro, ctx_retro = buscar_itens_estacao(
                    token, codigo, incluir_historico_retroativo=True
                )
                leituras_retro = parsear_leituras(
                    itens_retro,
                    codigo,
                    nome,
                    max_cota_estacao=max_cota_estacao,
                    escala=escala,
                )
                if leituras_retro:
                    itens = itens_retro
                    contexto = ctx_retro
                    leituras = leituras_retro
        except TokenExpiradoError:
            log.warning("Token rejeitado (401). Será renovado no próximo ciclo.")
            invalidar_token()
            break
        except Exception as exc:
            log.error("Erro ao consultar %s (%s): %s", nome, codigo, exc)
            time.sleep(PAUSA_ENTRE_ESTACOES_S)
            continue

        if leituras:
            novas = salvar_leituras(leituras, DB_PATH)
            ultima = max(leituras, key=lambda x: x.data_hora)
            estacoes_com_dados += 1
            cota_txt = (
                f"{ultima.cota_observada:.2f} m"
                if ultima.cota_observada is not None
                else "sem cota (chuva)"
            )
            log.info(
                "%s (%s) [%s | %s]: %d/%d válidas, %d novas | última %s em %s",
                nome,
                codigo,
                contexto,
                escala,
                len(leituras),
                len(itens),
                novas,
                cota_txt,
                ultima.data_hora,
            )
        else:
            estacoes_sem_cota += 1
            log.warning(
                "%s (%s) [%s | %s]: %d itens brutos, 0 leituras válidas (último estado válido preservado).",
                nome,
                codigo,
                contexto,
                escala,
                len(itens),
            )

        time.sleep(PAUSA_ENTRE_ESTACOES_S)

    log.info(
        "Ciclo concluído: %d/%d estações com dados (%d sem cota válida).",
        estacoes_com_dados,
        len(estacoes_config),
        estacoes_sem_cota,
    )
    return estacoes_com_dados > 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Ingestão telemétrica oficial da ANA para o SAMH.")
    parser.add_argument(
        "--once",
        action="store_true",
        help="Executa apenas um ciclo de ingestão e encerra (ideal para cron / GitHub Actions).",
    )
    parser.add_argument(
        "--daemon",
        action="store_true",
        help="Inicia a ingestão contínua desacoplada em background (grava PID e log em data/).",
    )
    parser.add_argument(
        "--status",
        action="store_true",
        help="Exibe se o daemon de ingestão em background está ativo.",
    )
    parser.add_argument(
        "--stop",
        action="store_true",
        help="Encerra o daemon de ingestão em background.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    if args.status:
        mostrar_status_daemon()
        return

    if args.stop:
        parar_daemon()
        return

    if args.daemon or DAEMON_ENV:
        iniciar_daemon_background()
        return

    inicializar_banco(DB_PATH)

    run_once = args.once or RUN_ONCE_ENV
    if run_once:
        ok = executar_ciclo()
        if not ok:
            sys.exit(1)
        return

    encerrar = False

    def _tratar_sinal(_signum: int, _frame: Any) -> None:
        nonlocal encerrar
        encerrar = True
        log.info("Sinal de encerramento recebido; encerrando após o ciclo atual.")

    signal.signal(signal.SIGINT, _tratar_sinal)
    signal.signal(signal.SIGTERM, _tratar_sinal)

    _registrar_pid_atual()
    try:
        while not encerrar:
            try:
                executar_ciclo()
            except Exception as exc:
                log.exception("Falha inesperada no ciclo: %s", exc)
            if encerrar:
                break
            log.info("Aguardando %ds para o próximo ciclo...\n", INTERVALO_CICLO_S)
            for _ in range(INTERVALO_CICLO_S):
                if encerrar:
                    break
                time.sleep(1)
    finally:
        _limpar_pid_atual()


if __name__ == "__main__":
    main()
