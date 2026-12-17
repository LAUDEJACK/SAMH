'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { EstacaoData, AlertaMapa } from '../components/MapaRS';

const MapaRS = dynamic(() => import('../components/MapaRS'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#072017] flex items-center justify-center text-emerald-400/50 text-sm rounded-lg border border-[#0e3829]">
      Carregando Geoprocessamento do RS em Tela Cheia...
    </div>
  ),
});

export interface AlertaInmet extends AlertaMapa {}

export default function MapaPage() {
  const [pontosMapa, setPontosMapa] = useState<EstacaoData[]>([]);
  const [estacaoSelecionada, setEstacaoSelecionada] = useState<string | undefined>(undefined);
  const [alertasVigentes, setAlertasVigentes] = useState<AlertaInmet[]>([]);

  const carregarPontos19 = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/stations', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setPontosMapa(data);
      }
    } catch (err) {
      console.warn('[SAMH Mapa] Falha ao buscar 19 pontos:', err);
    }
  }, []);

  useEffect(() => {
    carregarPontos19();
    const timer = setInterval(carregarPontos19, 60_000);
    return () => clearInterval(timer);
  }, [carregarPontos19]);

  useEffect(() => {
    async function carregarAlertasOficiais() {
      try {
        const res = await fetch('/api/v1/alertas', { cache: 'no-store' });
        if (!res.ok) return;

        const data = await res.json();

        if (Array.isArray(data)) {
          setAlertasVigentes(data);
          return;
        }

        if (data && typeof data === 'object') {
          const listaFormatada: AlertaInmet[] = [];

          Object.values(data).forEach((avisoItem: unknown) => {
            if (Array.isArray(avisoItem)) {
              avisoItem.forEach((aviso: Record<string, unknown>) => {
                const estadosAfetados = (aviso.estado || aviso.uflist || aviso.estados || []) as string[];
                if (estadosAfetados.includes('RS') || JSON.stringify(aviso).includes('RS')) {
                  let sev: 'amarelo' | 'laranja' | 'vermelho' = 'amarelo';
                  const severidadeStr = String(aviso.severidade || aviso.risco || '').toLowerCase();

                  if (severidadeStr.includes('vermelho') || severidadeStr.includes('grande perigo')) {
                    sev = 'vermelho';
                  } else if (severidadeStr.includes('laranja') || severidadeStr.includes('perigo')) {
                    sev = 'laranja';
                  }

                  listaFormatada.push({
                    id: String(aviso.id || Math.random()),
                    severidade: sev,
                    evento: typeof aviso.evento === 'string' ? aviso.evento : undefined,
                    titulo: String(aviso.titulo || aviso.aviso || aviso.evento || 'Alerta Meteorológico INMET'),
                    geocodes: Array.isArray(aviso.geocodes) ? aviso.geocodes.map(String) : [],
                    regioes: Array.isArray(aviso.municipios)
                      ? (aviso.municipios as string[])
                      : Array.isArray(aviso.area)
                        ? (aviso.area as string[])
                        : ['Rio Grande do Sul'],
                  });
                }
              });
            }
          });

          setAlertasVigentes(listaFormatada);
        }
      } catch (err) {
        console.warn('[SAMH Alertas] Falha ao carregar alertas locais:', err);
      }
    }

    carregarAlertasOficiais();
  }, []);

  const cardStyle = {
    backgroundColor: '#072017',
    borderColor: '#0e3829',
  };

  return (
    <main style={{ backgroundColor: '#03120c' }} className="h-screen w-screen text-emerald-50 p-4 md:p-6 flex flex-col font-sans overflow-hidden">
      <style jsx global>{`
        @keyframes pulseGlowMapa {
          0% {
            filter: drop-shadow(0 0 2px currentColor);
            opacity: 0.45;
          }
          50% {
            filter: drop-shadow(0 0 14px currentColor);
            opacity: 0.85;
          }
          100% {
            filter: drop-shadow(0 0 2px currentColor);
            opacity: 0.45;
          }
        }
        .pulse-glow-alerta-amarelo {
          color: #eab308;
          animation: pulseGlowMapa 2.5s infinite ease-in-out;
        }
        .pulse-glow-alerta-laranja {
          color: #f97316;
          animation: pulseGlowMapa 2s infinite ease-in-out;
        }
        .pulse-glow-alerta-vermelho {
          color: #ef4444;
          animation: pulseGlowMapa 1.5s infinite ease-in-out;
        }
      `}</style>

      <div className="flex flex-col h-full w-full">
        <header className="flex justify-between items-center mb-3 pb-3 border-b border-[#0e3829] flex-shrink-0">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
              SAMH — Visualização do Mapa
            </h1>
            <p className="text-xs text-emerald-300/60">
              Monitoramento espacial e georreferenciamento de alertas oficiais no Rio Grande do Sul
            </p>
          </div>
          <Link
            href="/"
            style={cardStyle}
            className="border px-5 py-2.5 rounded-lg text-xs md:text-sm font-bold text-white hover:border-emerald-400/50 hover:bg-emerald-900/30 transition-all uppercase tracking-wider flex items-center justify-center shadow-md"
          >
            &larr; VOLTAR AO DASHBOARD
          </Link>
        </header>

        <div style={cardStyle} className="border rounded-lg p-1 flex-1 w-full relative shadow-2xl">
          <MapaRS
            estacoes={pontosMapa}
            estacaoSelecionadaCodigo={estacaoSelecionada}
            onSelectEstacao={(codigo) => setEstacaoSelecionada(codigo)}
            onDataUpdated={(novos) => setPontosMapa(novos)}
            center={[-30.15, -53.35]}
            zoom={7.5}
            alwaysShowTooltips={true}
            autoFitBounds={false}
            enableAutoRefresh={false}
            alertasInmet={alertasVigentes}
          />

          <div className="absolute top-3 right-3 z-[9999] bg-[#03120c]/90 backdrop-blur-md border border-[#0e3829] text-emerald-300 px-3 py-2 rounded-md text-xs shadow-2xl flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${alertasVigentes.length > 0 ? 'bg-amber-400 animate-ping' : 'bg-emerald-500'}`} />
            <span>{alertasVigentes.length > 0 ? `${alertasVigentes.length} Alerta(s) Ativo(s)` : 'Sem Alertas Meteorológicos Vigentes'}</span>
          </div>

          <div className="absolute bottom-3 left-14 z-[9999] bg-[#03120c]/90 backdrop-blur-md border border-[#0e3829] text-emerald-300 px-3 py-1.5 rounded-md text-[11px] font-mono shadow-2xl pointer-events-none">
            Desenvolvido por Laudecir Jr. Cardoso | SAMH — 2026
          </div>
        </div>
      </div>
    </main>
  );
}