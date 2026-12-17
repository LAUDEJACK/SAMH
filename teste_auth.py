import requests

# Suas credenciais exatas
IDENTIFICADOR = "02908062089"
SENHA = "qw_nnqrv"

# 1. Rota oficial do Swagger da ANA
url = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/OAuth/v1"

headers = {
    "Identificador": IDENTIFICADOR,
    "Senha": SENHA,
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
}

print(f"Testando conexão com: {url}")
try:
    response = requests.get(url, headers=headers, timeout=15)
    print(f"Status Code: {response.status_code}")
    print(f"Headers da Resposta: {response.headers}")
    print(f"Corpo da Resposta: {response.text}")
except Exception as e:
    print(f"Erro na conexão: {e}")