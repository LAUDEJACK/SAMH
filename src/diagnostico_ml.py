import os
import sqlite3
import pandas as pd

DB_PATH = os.path.join("data", "samh_data.db")

if not os.path.exists(DB_PATH):
    raise FileNotFoundError(f"Banco não encontrado em: {os.path.abspath(DB_PATH)}")

conn = sqlite3.connect(DB_PATH)

tabelas = pd.read_sql_query(
    "SELECT name FROM sqlite_master WHERE type='table';", conn
)
print("Tabelas no banco:", tabelas["name"].tolist())

query = """
SELECT 
    codigo_estacao,
    COUNT(*) as total_leituras,
    MIN(data_hora) as primeira_leitura,
    MAX(data_hora) as ultima_leitura,
    ROUND(MIN(cota_observada), 2) as cota_min,
    ROUND(MAX(cota_observada), 2) as cota_max
FROM leituras_telemetricas
WHERE cota_observada IS NOT NULL
GROUP BY codigo_estacao
ORDER BY total_leituras DESC;
"""

df = pd.read_sql_query(query, conn)
conn.close()

print("\nResumo por estação:")
print(df.to_string(index=False))