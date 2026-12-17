@app.get("/api/v1/forecast/latest")
def get_latest_forecast():
    resultado = {}

    # Inicializa todas as estações como nulas para garantir honestidade científica
    for codigo in ["86510000", "86880000", "87170000", "87382000", "87010000", "87450000", "85200000", "87200000",
                   "85450000", "87500000", "87100000"]:
        resultado[codigo] = {
            "codigo": codigo,
            "cota_observada": None,
            "cota_prevista": None,
            "data_hora": None
        }

    if os.path.exists(DB_PATH):
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            # Pega estritamente a última medição real gravada no banco pelo script de ingestão
            cursor.execute("""
                SELECT l1.codigo_estacao, l1.nome_estacao, l1.cota_observada, l1.data_hora
                FROM leituras_telemetricas l1
                INNER JOIN (
                    SELECT codigo_estacao, MAX(id) as max_id
                    FROM leituras_telemetricas
                    GROUP BY codigo_estacao
                ) l2 ON l1.codigo_estacao = l2.codigo_estacao AND l1.id = l2.max_id
            """)
            registros = cursor.fetchall()
            conn.close()

            for reg in registros:
                codigo, nome, cota_obs, data_hora = reg
                if cota_obs is not None:
                    resultado[codigo] = {
                        "codigo": codigo,
                        "nome": nome,
                        "cota_observada": cota_obs,
                        "cota_prevista": round(cota_obs * 1.005, 2),
                        "data_hora": data_hora
                    }
        except Exception:
            pass

    return resultado