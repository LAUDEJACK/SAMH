import csv
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ESTACOES_43 = [
    ("Vacaria", "2850045", "ANA"),
    ("Getúlio Vargas", "72580500", "DCRS"),
    ("Passo Fundo", "73371000", "DCRS"),
    ("Iraí (ANA)", "74100000", "ANA"),
    ("Iraí (DCRS)", "74087500", "DCRS"),
    ("Porto Lucena / Porto Xavier", "74910010", "DCRS"),
    ("Santa Rosa", "74746700", "DCRS"),
    ("Garruchos", "75550000", "ANA"),
    ("Passo São Borja", "75780000", "ANA"),
    ("São Borja", "75779900", "DCRS"),
    ("Itaqui", "75900000", "ANA"),
    ("Santo Ângelo", "75230000", "ANA"),
    ("Ijuí", "75180500", "DCRS"),
    ("Alegrete", "76750000", "ANA"),
    ("Alegrete (DCRS)", "76748978", "DCRS"),
    ("Passo dos Britos", "76700000", "ANA"),
    ("Rosário do Sul", "76310000", "ANA"),
    ("Dom Pedrito", "76250501", "DCRS"),
    ("Manoel Viana", "76560003", "DCRS"),
    ("Uruguaiana", "77150000", "ANA"),
    ("Quaraí (ANA)", "77500000", "ANA"),
    ("Quaraí (DCRS)", "77499010", "DCRS"),
    ("Bagé", "79099870", "DCRS"),
    ("Estância do Espantoso", "79400000", "ANA"),
    ("Torres", "84991510", "DCRS"),
    ("Dona Francisca", "85400000", "ANA"),
    ("Cachoeira do Sul", "85642200", "DCRS"),
    ("Santa Cruz do Sul", "85820000", "DCRS"),
    ("Rio Pardo (ANA)", "85900000", "ANA"),
    ("São Jerônimo", "85930001", "DCRS"),
    ("Muçum", "86510000", "ANA"),
    ("Encantado", "86720000", "ANA"),
    ("Santa Tereza", "86472600", "ANA"),
    ("Estrela", "86879300", "ANA"),
    ("Montenegro", "87271100", "DCRS"),
    ("São Leopoldo", "87382000", "ANA"),
    ("Canoas / Albatroz", "87406000", "ANA"),
    ("Triunfo", "87010000", "SEMA-RS"),
    ("Porto Alegre (Cais Mauá C6)", "87450004", "SEMA-RS"),
    ("Mostardas", "87420600", "DCRS"),
    ("Pelotas", "87953000", "DCRS"),
    ("Passo das Pedras", "88260000", "ANA"),
    ("Jaguarão", "88300040", "DCRS"),
]


def fetch_url(url: str, headers: dict[str, str], timeout: int = 12) -> tuple[int, str]:
    req = Request(url, headers=headers)
    try:
        with urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            return resp.status, body
    except HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:300]
        return e.code, body
    except URLError as e:
        return 0, f"URLError: {e.reason}"
    except Exception as e:
        return -1, f"Erro: {e}"


def main() -> None:
    base_url = os.getenv("ANA_API_BASE_URL", "").strip()
    token = os.getenv("ANA_API_TOKEN", "").strip()
    headers = {"User-Agent": "SAMH-Audit/1.0"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    # Candidatos de consulta (usa ANA_API_BASE_URL se você já tiver um proxy/endpoint próprio)
    candidates: list[tuple[str, str]] = []
    if base_url:
        candidates.append(("custom_env", base_url))
    candidates.append((
        "ana_telemetria_xml_7d",
        "https://telemetriaws1.ana.gov.br/ServiceANA.asmx/DadosHidrometeorologicos",
    ))

    print(f"Testando {len(ESTACOES_43)} estações em {datetime.now(timezone.utc).isoformat()}")

    out_dir = Path("audit_ana")
    out_dir.mkdir(exist_ok=True)
    resultados = []

    for cidade, codigo, resp in ESTACOES_43:
        status_final = "sem_endpoint"
        detalhe = ""
        usado = ""

        for nome_ep, ep in candidates:
            if nome_ep == "ana_telemetria_xml_7d":
                qs = urlencode({
                    "codEstacao": codigo,
                    "dataInicio": "21/12/2026",
                    "dataFim": "28/12/2026",
                })
                url = f"{ep}?{qs}"
            else:
                sep = "&" if "?" in ep else "?"
                url = f"{ep}{sep}codigo={codigo}"

            code, body = fetch_url(url, headers=headers)
            usado = nome_ep
            if code == 200:
                tem_dado = ("<DadosHidrometeorologicos>" in body and "DataHora" in body) or (
                    len(body.strip()) > 20 and "<string" not in body
                )
                status_final = "ok_com_corpo" if tem_dado else "200_vazio"
                detalhe = body.strip().replace("\n", " ")[:140]
                break
            else:
                status_final = f"http_{code}"
                detalhe = body.strip().replace("\n", " ")[:140]

        resultados.append({
            "cidade": cidade,
            "codigo": codigo,
            "resp_planilha": resp,
            "endpoint": usado,
            "status": status_final,
            "detalhe": detalhe,
        })
        print(f"[{codigo}] {cidade:<28} ({resp:<7}) -> {status_final}")
        time.sleep(0.25)

    csv_path = out_dir / "resultado_ana_43.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(resultados[0].keys()))
        writer.writeheader()
        writer.writerows(resultados)

    json_path = out_dir / "resultado_ana_43.json"
    json_path.write_text(json.dumps(resultados, ensure_ascii=False, indent=2), encoding="utf-8")

    resumo: dict[str, int] = {}
    for r in resultados:
        resumo[r["status"]] = resumo.get(r["status"], 0) + 1
    print("\nResumo:", resumo)
    print(f"Salvos em: {csv_path} e {json_path}")


if __name__ == "__main__":
    main()
