"""Etapa 1 do SAMH: valida a estação oficial (ANA) de cada um dos 19 pontos de referência.

Para cada ponto:
- confere se a estação âncora atual existe no inventário e mostra o que ela realmente é;
- lista estações fluviométricas, telemétricas e em operação num raio da cidade;
- testa as mais próximas na rota de série telemétrica (últimas 24 h) e informa
    última cota, idade da leitura e se a escala parece suspeita.

Uso:
    python validar_pontos_referencia.py
    python validar_pontos_referencia.py --raio 70 --max 4 --pausa 2.5
    python validar_pontos_referencia.py --so P09 P13        (apenas alguns pontos)

Lê ANA_IDENTIFICADOR / ANA_SENHA do ambiente ou de um .env (pasta do script ou pasta acima).
Faz 1 login, 1 consulta de inventário e ~3 consultas por ponto, com pausa entre elas.
Saída: relatório no terminal + validacao_pontos.csv
"""
import argparse
import csv
import math
import os
import sys
import time
import unicodedata
from datetime import datetime

import requests
from requests.adapters import HTTPAdapter
from urllib3.util import ssl_
from urllib3.util.retry import Retry

BASE = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas"
VERIFY = os.getenv("ANA_VERIFY_SSL", "true").lower() != "false"
ESCALA_SUSPEITA_M = 50.0   # acima disso, provavelmente cota altimétrica / outra estação
IDADE_MAX_H = 6.0          # leitura mais velha que isso = desatualizada

DEFAULT_ANA_IDENTIFICADOR = "02908062089"
DEFAULT_ANA_SENHA = "qw_nnqrv"

# (id, cidade, rio, lat, lon, âncora atual, outras estações citadas no route.ts)
PONTOS = [
    ("P01", "Muçum", "Rio Taquari", -29.1667, -51.8694, "86510000", []),
    ("P02", "Estrela", "Rio Taquari", -29.5017, -51.9617, "86880000", []),
    ("P03", "Montenegro", "Rio Caí", -29.6889, -51.4614, "87170000", []),
    ("P04", "São Leopoldo", "Rio dos Sinos", -29.7603, -51.1472, "87382000", []),
    ("P05", "Canoas", "Rio Gravataí", -29.9178, -51.1836, None, []),
    ("P06", "Salto do Jacuí", "Rio Jacuí", -29.0864, -53.2147, None, []),
    ("P07", "Triunfo", "Rio Jacuí", -29.9417, -51.7222, "87010000", []),
    ("P08", "Porto Alegre", "Lago Guaíba", -30.0346, -51.2177, "87450000", []),
    ("P09", "Santa Maria", "Rio Vacacaí / Vacacaí Mirim", -29.6842, -53.8069, "85200000", []),
    ("P10", "Santa Cruz do Sul", "Rio Pardo", -29.7175, -52.4258, None, []),
    ("P11", "Alegrete", "Rio Ibicuí / Ibirapuitã", -29.7839, -55.7919, "87100000", []),
    ("P12", "Quaraí", "Rio Quaraí", -30.3875, -56.4514, None, []),
    ("P13", "Uruguaiana", "Rio Uruguai", -29.7547, -57.0883, "87200000", []),
    ("P14", "Rosário do Sul", "Rio Santa Maria", -30.2564, -54.9147, None, []),
    ("P15", "São Luiz Gonzaga", "Rio Ijuí", -28.4083, -54.9608, None, []),
    ("P16", "Jaguarão", "Rio Jaguarão / Lagoa Mirim", -32.5653, -53.3758, None, []),
    ("P17", "Pelotas", "Rio Camaquã / Canal São Gonçalo", -31.7654, -52.3376, "87500000", []),
    ("P18", "Santa Rosa", "Rio Turvo", -27.8708, -54.4814, "74746000", ["74699002", "74746700"]),
    ("P19", "Erechim", "Rio Uruguai / Alto Uruguai", -27.6342, -52.2739, "74500000", ["74087500"]),
]


def carregar_env():
    pasta = os.path.dirname(os.path.abspath(__file__))
    for p in (os.path.join(pasta, ".env"), os.path.join(pasta, "..", ".env")):
        if os.path.isfile(p):
            for linha in open(p, encoding="utf-8-sig"):
                linha = linha.strip()
                if linha and not linha.startswith("#") and "=" in linha:
                    k, v = linha.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip("\"'"))
            return


class Adaptador(HTTPAdapter):
    def init_poolmanager(self, *a, **kw):
        ctx = ssl_.create_urllib3_context()
        ctx.set_ciphers("DEFAULT@SECLEVEL=1")
        if not VERIFY:
            ctx.check_hostname = False
        kw["ssl_context"] = ctx
        return super().init_poolmanager(*a, **kw)


def sessao(com_retry):
    s = requests.Session()
    retry = Retry(total=3, backoff_factor=3, status_forcelist=(429, 500, 502, 503, 504),
                  allowed_methods=("GET",), respect_retry_after_header=True,
                  raise_on_status=False) if com_retry else 0
    s.mount("https://", Adaptador(max_retries=retry))
    s.verify = VERIFY
    s.headers["User-Agent"] = "samh-validacao/1.0"
    return s


def norm(t):
    return unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode().lower().strip()


def num(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None


def km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def descrever(it, lat, lon):
    la, lo = num(it.get("Latitude")), num(it.get("Longitude"))
    d = km(lat, lon, la, lo) if la is not None and lo is not None else None
    return {
        "codigo": str(it.get("codigoestacao")).strip(),
        "nome": str(it.get("Estacao_Nome") or "").strip(),
        "municipio": str(it.get("Municipio_Nome") or "").strip(),
        "tipo": str(it.get("Tipo_Estacao") or "").strip(),
        "operando": str(it.get("Operando")) == "1",
        "telemetrica": bool(it.get("Data_Periodo_Telemetrica_Inicio")) and not it.get("Data_Periodo_Telemetrica_Fim"),
        "dist_km": d,
        "lat": la,
        "lon": lo,
    }


def validar(sd, headers, codigo, cache):
    if codigo in cache:
        return cache[codigo]
    params = {
        "Código da Estação": int(codigo),
        "Tipo Filtro Data": "DATA_ULTIMA_ATUALIZACAO",
        "Data de Busca (yyyy-MM-dd)": datetime.now().strftime("%Y-%m-%d"),
        "Range Intervalo de busca": "HORA_24",
    }
    res = {"status": "ERRO", "http": None, "n": 0, "validas": 0, "ultima_cota_m": None,
           "ultima_hora": None, "idade_h": None, "min_m": None, "max_m": None}
    try:
        r = sd.get(f"{BASE}/HidroinfoanaSerieTelemetricaAdotada/v1", headers=headers, params=params, timeout=90)
        res["http"] = r.status_code
        if r.status_code == 401:
            sys.exit("Token rejeitado (401). Rode de novo em alguns minutos.")
        if r.status_code == 200:
            itens = r.json().get("items") or []
            res["n"] = len(itens)
            pontos = []
            for it in itens:
                c, dh = it.get("Cota_Adotada"), it.get("Data_Hora_Medicao")
                if c in (None, "") or not dh or str(it.get("Cota_Adotada_Status", "0")) == "2":
                    continue
                v = num(c)
                if v is not None:
                    pontos.append((str(dh).strip(), v / 100.0))
            res["validas"] = len(pontos)
            if pontos:
                pontos.sort()
                dh, v = pontos[-1]
                res["ultima_hora"], res["ultima_cota_m"] = dh, round(v, 3)
                vs = [p[1] for p in pontos]
                res["min_m"], res["max_m"] = round(min(vs), 3), round(max(vs), 3)
                try:
                    res["idade_h"] = round((datetime.now() - datetime.strptime(dh[:19], "%Y-%m-%d %H:%M:%S")).total_seconds() / 3600, 1)
                except ValueError:
                    pass
                if v > ESCALA_SUSPEITA_M:
                    res["status"] = "ESCALA_SUSPEITA"
                elif res["idade_h"] is not None and res["idade_h"] > IDADE_MAX_H:
                    res["status"] = "DESATUALIZADA"
                else:
                    res["status"] = "OK"
            else:
                res["status"] = "SEM_DADOS"
        else:
            res["status"] = f"HTTP_{r.status_code}"
    except Exception as e:  # noqa: BLE001
        res["status"] = f"EXCECAO: {str(e)[:60]}"
    cache[codigo] = res
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raio", type=float, default=50.0, help="raio de busca em km (padrão 50)")
    ap.add_argument("--max", type=int, default=3, help="candidatas testadas por ponto (padrão 3)")
    ap.add_argument("--pausa", type=float, default=2.0, help="pausa entre consultas, em s (padrão 2)")
    ap.add_argument("--so", nargs="*", help="ids de pontos para validar (ex.: P09 P13)")
    args = ap.parse_args()

    carregar_env()
    ident = os.getenv("ANA_IDENTIFICADOR", DEFAULT_ANA_IDENTIFICADOR).strip()
    senha = os.getenv("ANA_SENHA", DEFAULT_ANA_SENHA).strip()
    if not ident or not senha:
        sys.exit("Defina ANA_IDENTIFICADOR e ANA_SENHA (ambiente ou .env).")

    sa, sd = sessao(False), sessao(True)
    r = sa.get(f"{BASE}/OAUth/v1", headers={"Identificador": ident, "Senha": senha}, timeout=90)
    print("AUTH:", r.status_code)
    token = (r.json().get("items") or {}).get("tokenautenticacao") if r.status_code == 200 else None
    if not token:
        sys.exit(f"Sem token: HTTP {r.status_code} {r.text[:200]}")
    H = {"Authorization": f"Bearer {token}"}

    itens = None
    for params in ({"Unidade Federativa": "RS"}, {"UnidadeFederativa": "RS"}, {"Unidade_Federativa": "RS"}):
        resp = sd.get(f"{BASE}/HidroInventarioEstacoes/v1", headers=H, params=params, timeout=180)
        print(f"Inventário {params}: HTTP {resp.status_code}")
        if resp.status_code == 200:
            try:
                dados = resp.json().get("items")
            except ValueError:
                dados = None
            if isinstance(dados, list) and dados:
                itens = dados
                break
        else:
            print("  corpo:", resp.text[:200])
    if not itens:
        sys.exit("Não consegui o inventário. Me envie a saída acima (e o nome do parâmetro de UF no Swagger).")
    print(f"{len(itens)} estações no inventário do RS.\n")

    inv = {str(it.get("codigoestacao")).strip(): it for it in itens}
    cache, linhas = {}, []

    for pid, cidade, rio, lat, lon, ancora, extras in PONTOS:
        if args.so and pid not in args.so:
            continue
        print("=" * 100)
        print(f"{pid} {cidade} ({rio})  ref=({lat}, {lon})")

        # âncora atual
        if ancora:
            it = inv.get(ancora)
            if it:
                d = descrever(it, lat, lon)
                dist = f"{d['dist_km']:.1f} km" if d["dist_km"] is not None else "?"
                print(f"  âncora atual {ancora}: {d['nome']} ({d['municipio']}) | {d['tipo']} | "
                      f"{'operando' if d['operando'] else 'NÃO operando'} | "
                      f"{'telemétrica' if d['telemetrica'] else 'SEM telemetria'} | a {dist} da cidade")
            else:
                print(f"  âncora atual {ancora}: NÃO ENCONTRADA no inventário do RS")
        else:
            print("  âncora atual: (nenhuma)")

        # candidatas
        cands = []
        for it in itens:
            d = descrever(it, lat, lon)
            if "fluvio" not in norm(d["tipo"]) or not d["operando"] or not d["telemetrica"]:
                continue
            perto = d["dist_km"] is not None and d["dist_km"] <= args.raio
            mesmo_mun = norm(d["municipio"]) == norm(cidade)
            if perto or mesmo_mun:
                cands.append(d)
        cands.sort(key=lambda x: (x["dist_km"] if x["dist_km"] is not None else 9e9))
        escolhidas = cands[: args.max]
        codigos = {c["codigo"] for c in escolhidas}
        for cod in [ancora, *extras]:
            if cod and cod not in codigos and cod in inv:
                escolhidas.append(descrever(inv[cod], lat, lon))
                codigos.add(cod)

        if not escolhidas:
            print(f"  nenhuma candidata fluviométrica/telemétrica/operando em {args.raio:.0f} km. Aumente --raio.")
            linhas.append({"ponto": pid, "cidade": cidade, "codigo": "", "status": "SEM_CANDIDATA"})
            continue

        for c in escolhidas:
            res = validar(sd, H, c["codigo"], cache)
            time.sleep(args.pausa)
            marca = " <- âncora atual" if c["codigo"] == ancora else (" <- citada no route.ts" if c["codigo"] in extras else "")
            dist = f"{c['dist_km']:.1f} km" if c["dist_km"] is not None else "?"
            if res["ultima_cota_m"] is not None:
                det = (f"última {res['ultima_cota_m']:.2f} m em {res['ultima_hora']} (há {res['idade_h']} h) | "
                       f"24h: {res['min_m']:.2f}..{res['max_m']:.2f} m | {res['validas']}/{res['n']} válidas")
            else:
                det = f"HTTP {res['http']} | {res['n']} itens"
            print(f"  [{res['status']:<15}] {c['codigo']} {c['nome'][:30]:<30} ({c['municipio'][:18]}) a {dist}{marca}\n"
                  f"                    {det}")
            linhas.append({
                "ponto": pid, "cidade": cidade, "codigo": c["codigo"], "nome": c["nome"],
                "municipio": c["municipio"], "dist_km": None if c["dist_km"] is None else round(c["dist_km"], 1),
                "ancora_atual": c["codigo"] == ancora, "status": res["status"],
                "ultima_cota_m": res["ultima_cota_m"], "ultima_hora": res["ultima_hora"],
                "idade_h": res["idade_h"], "min_24h_m": res["min_m"], "max_24h_m": res["max_m"],
                "lat": c["lat"], "lon": c["lon"],
            })

    campos = ["ponto", "cidade", "codigo", "nome", "municipio", "dist_km", "ancora_atual", "status",
              "ultima_cota_m", "ultima_hora", "idade_h", "min_24h_m", "max_24h_m", "lat", "lon"]
    with open("validacao_pontos.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=campos, delimiter=";", extrasaction="ignore")
        w.writeheader()
        w.writerows(linhas)
    print("\nSalvo: validacao_pontos.csv")
    print("Resumo por ponto (primeira candidata OK mais próxima = sugestão, ainda a confirmar):")
    vistos = set()
    for ln in linhas:
        if ln["ponto"] in vistos:
            continue
        if ln.get("status") == "OK":
            vistos.add(ln["ponto"])
            print(f"  {ln['ponto']} {ln['cidade']:<18} -> {ln['codigo']} {ln['nome']} ({ln['dist_km']} km)")
    faltam = [p[0] + " " + p[1] for p in PONTOS if p[0] not in vistos and (not args.so or p[0] in args.so)]
    if faltam:
        print("  Sem candidata OK:", ", ".join(faltam))


if __name__ == "__main__":
    main()