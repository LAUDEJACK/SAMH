from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from datetime import datetime, timedelta

import requests
import urllib3
from requests.adapters import HTTPAdapter
from urllib3.util import ssl_

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("samh.diagnostico")

BASE_URL = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas"
AUTH_ENDPOINT = f"{BASE_URL}/OAUth/v1"
SERIE_ENDPOINT = f"{BASE_URL}/HidroinfoanaSerieTelemetricaAdotada/v1"

IDENTIFICADOR = os.getenv("ANA_IDENTIFICADOR", "02908062089").strip()
SENHA = os.getenv("ANA_SENHA", "qw_nnqrv").strip()
VERIFY_SSL = os.getenv("ANA_VERIFY_SSL", "true").lower() != "false"

ESTACAO_TESTE = 86510000
TIPO_FILTRO_DATA = os.getenv("ANA_TIPO_FILTRO", "DATA_ULTIMA_ATUALIZACAO")
RANGE_TESTE = os.getenv("ANA_RANGE", "MINUTO_5")

if not VERIFY_SSL:
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


@dataclass(frozen=True)
class DiagnosticoResultado:
    status_code: int
    request_url: str
    body: str


class AnaSslAdapter(HTTPAdapter):
    """Configura contexto TLS compatível com o gateway da ANA."""

    def init_poolmanager(self, *args, **kwargs) -> None:
        context = ssl_.create_urllib3_context()
        context.set_ciphers("DEFAULT@SECLEVEL=1")
        if not VERIFY_SSL:
            context.check_hostname = False
        kwargs["ssl_context"] = context
        return super().init_poolmanager(*args, **kwargs)


def criar_sessao() -> requests.Session:
    session = requests.Session()
    session.mount("https://", AnaSslAdapter())
    session.verify = VERIFY_SSL
    session.headers.update({
        "User-Agent": "samh-ingestao/1.2",
        "Accept": "*/*",
    })
    return session


def autenticar(session: requests.Session) -> str:
    response = session.get(
        AUTH_ENDPOINT,
        headers={
            "Identificador": IDENTIFICADOR,
            "Senha": SENHA,
        },
        timeout=25,
    )
    response.raise_for_status()
    payload = response.json()

    items = payload.get("items") if isinstance(payload, dict) else {}
    token = (items or {}).get("tokenautenticacao") or (
        payload.get("tokenautenticacao") if isinstance(payload, dict) else None
    )
    if not token:
        raise RuntimeError(f"Autenticação HTTP 200 sem tokenautenticacao: {payload}")

    return str(token).strip()


def consultar_serie_teste(
    session: requests.Session,
    token: str,
    codigo_estacao: int,
    data_busca: str,
    tipo_filtro: str,
    range_busca: str,
) -> DiagnosticoResultado:
    params = {
        "Código da Estação": codigo_estacao,
        "Tipo Filtro Data": tipo_filtro,
        "Data de Busca (yyyy-MM-dd)": data_busca,
        "Range Intervalo de busca": range_busca,
    }
    response = session.get(
        SERIE_ENDPOINT,
        headers={"Authorization": f"Bearer {token}"},
        params=params,
        timeout=45,
    )
    return DiagnosticoResultado(
        status_code=response.status_code,
        request_url=response.url,
        body=response.text,
    )


def main() -> None:
    session = criar_sessao()
    try:
        token = autenticar(session)
        log.info("Token obtido com sucesso.")
    except Exception as exc:
        log.error("Falha na autenticação: %s", exc)
        return

    hoje = datetime.now().strftime("%Y-%m-%d")
    resultado = consultar_serie_teste(
        session=session,
        token=token,
        codigo_estacao=ESTACAO_TESTE,
        data_busca=hoje,
        tipo_filtro=TIPO_FILTRO_DATA,
        range_busca=RANGE_TESTE,
    )

    log.info("HTTP Status: %s", resultado.status_code)
    log.info("Request URL: %s", resultado.request_url)
    log.info("Response Body:\n%s", resultado.body[:2000])

    if resultado.status_code != 200:
        ontem = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
        log.info("Testando data anterior (%s) para comparar...", ontem)
        res_ontem = consultar_serie_teste(
            session=session,
            token=token,
            codigo_estacao=ESTACAO_TESTE,
            data_busca=ontem,
            tipo_filtro=TIPO_FILTRO_DATA,
            range_busca=RANGE_TESTE,
        )
        log.info("HTTP Status (ontem): %s", res_ontem.status_code)
        log.info("Response Body (ontem):\n%s", res_ontem.body[:2000])


if __name__ == "__main__":
    main()