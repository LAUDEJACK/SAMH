'use client';

import { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useTelemetria } from '../utils/useTelemetria';
import { EstacaoData } from '../baciasConfig';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

const MapaRS = dynamic(() => import('../components/MapaRS'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[300px] bg-[#072017] flex items-center justify-center text-emerald-400/50 text-xs rounded-lg border border-[#0e3829]">
      Carregando Geoprocessamento do RS...
    </div>
  )
});

export default function RelatoriosPage() {
  const { estacoes } = useTelemetria();
  const [estacaoSelecionada, setEstacaoSelecionada] = useState<EstacaoData | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const graficoHojeRef = useRef<HTMLDivElement>(null);
  const grafico30DiasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (estacoes && estacoes.length > 0 && !estacaoSelecionada) {
      setEstacaoSelecionada(estacoes[0]);
    }
  }, [estacoes, estacaoSelecionada]);

  const estacaoAtual = estacaoSelecionada || estacoes[0];

  const cardStyle = {
    backgroundColor: '#072017',
    borderColor: '#0e3829'
  };

  const dadosHoje = [
    { hora: '00:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '03:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '06:00', cota_observada: 2.81, cota_prevista: 2.82 },
    { hora: '09:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '12:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '15:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '18:00', cota_observada: 2.8, cota_prevista: 2.81 },
    { hora: '21:00', cota_observada: 2.8, cota_prevista: 2.81 },
  ];

  const dados30Dias = [
    { data: '26/08', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '28/08', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '30/08', cota_observada: 2.9, cota_prevista: 2.82 },
    { data: '01/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '03/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '05/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '07/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '09/09', cota_observada: 2.7, cota_prevista: 2.75 },
    { data: '11/09', cota_observada: 2.6, cota_prevista: 2.70 },
    { data: '13/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '15/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '17/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '19/09', cota_observada: 2.7, cota_prevista: 2.75 },
    { data: '21/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '23/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '25/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '27/09', cota_observada: 2.8, cota_prevista: 2.81 },
    { data: '29/09', cota_observada: 2.8, cota_prevista: 2.81 },
  ];

  const handleExport = async (tipo: 'selecionada' | 'todas') => {
    setExportOpen(false);
    setIsExporting(true);

    try {
      const { generateSingleReportPDF, generateAllStationsReportPDF } = await import('../utils/generatePDF');

      if (tipo === 'selecionada') {
        if (estacaoAtual) {
          await generateSingleReportPDF(
            estacaoAtual,
            graficoHojeRef.current,
            grafico30DiasRef.current
          );
        }
      } else {
        await generateAllStationsReportPDF(estacoes);
      }
    } catch (err) {
      console.error('Erro ao gerar relatório em PDF:', err);
      alert('Erro ao tentar gerar o PDF. Verifique o console.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectEstacaoByCodigo = (codigo: string) => {
    const est = estacoes.find((item) => item.codigo === codigo);
    if (est) {
      setEstacaoSelecionada(est);
    }
  };

  if (!estacaoAtual) return null;

  return (
    <main style={{ backgroundColor: '#03120c' }} className="min-h-screen text-emerald-50 p-6 flex flex-col justify-between font-sans relative">
      <div>
        {/* CABEÇALHO */}
        <header className="flex justify-between items-center mb-6 pb-4 border-b border-[#0e3829]">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">SAMH</h1>
            <p className="text-xs text-emerald-300/60">Sistema Automatizado de Monitoramento Hidrológico</p>
          </div>
          <Link
            href="/"
            style={cardStyle}
            className="border px-10 py-4 rounded-lg text-sm font-bold text-white hover:border-emerald-400/50 hover:bg-emerald-900/30 transition-all uppercase tracking-wider flex items-center justify-center shadow-md"
          >
            VOLTAR
          </Link>
        </header>

        {/* ESTRUTURA PRINCIPAL */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">

          {/* COLUNA DA ESQUERDA */}
          <div className="flex flex-col gap-6">

            {/* PAINEL MENSAGEM DO ALERTA */}
            <div style={cardStyle} className="p-4 rounded-lg border">
              <h2 className="font-bold text-white text-sm uppercase tracking-wide">
                MENSAGEM DO ALERTA: <span className="text-emerald-400">BACIA {estacaoAtual.nome.toUpperCase()} ({estacaoAtual.rio.toUpperCase()}) — NÍVEL ESTÁVEL</span>
              </h2>
            </div>

            {/* GRÁFICO 1: HISTÓRICO E TENDÊNCIA (HOJE) */}
            <div ref={graficoHojeRef} style={cardStyle} className="border p-5 rounded-lg">
              <h3 className="text-md font-bold mb-4 text-white">Histórico e Tendência ( HOJE )</h3>
              <div style={{ width: '100%', height: '200px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dadosHoje} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#0e3829" />
                    <XAxis dataKey="hora" stroke="#6ee7b7" fontSize={10} />
                    <YAxis stroke="#6ee7b7" fontSize={10} unit="m" />
                    <Tooltip contentStyle={{ backgroundColor: '#03120c', borderColor: '#0e3829', color: '#fff' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="cota_observada" name="Cota Observada (m)" stroke="#38bdf8" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="cota_prevista" name="Cota Prevista (m)" stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* GRÁFICO 2: HISTÓRICO E TENDÊNCIA (ÚLTIMOS 30 DIAS) */}
            <div ref={grafico30DiasRef} style={cardStyle} className="border p-5 rounded-lg">
              <h3 className="text-md font-bold mb-4 text-white">Histórico e Tendência (Últimos 30 dias)</h3>
              <div style={{ width: '100%', height: '200px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dados30Dias} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#0e3829" />
                    <XAxis dataKey="data" stroke="#6ee7b7" fontSize={10} />
                    <YAxis stroke="#6ee7b7" fontSize={10} unit="m" />
                    <Tooltip contentStyle={{ backgroundColor: '#03120c', borderColor: '#0e3829', color: '#fff' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="cota_observada" name="Cota Observada (m)" stroke="#38bdf8" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="cota_prevista" name="Cota Prevista (m)" stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>

          {/* COLUNA DA DIREITA */}
          <div className="flex flex-col gap-6 h-full">

            {/* BOTÕES DE TOPO DA COLUNA DIREITA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative">
              <div style={cardStyle} className="p-4 min-h-[56px] rounded-lg border text-center flex items-center justify-center">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  SELECIONE A BACIA CLICANDO NO MAPA
                </span>
              </div>

              {/* BOTÃO EXPORTAR COM DROPDOWN */}
              <div className="relative">
                <button
                  onClick={() => setExportOpen(!exportOpen)}
                  disabled={isExporting}
                  style={cardStyle}
                  className="w-full p-4 min-h-[56px] rounded-lg border text-center font-bold text-xs text-white uppercase tracking-wider hover:border-emerald-400/50 transition-all flex items-center justify-center gap-2"
                >
                  {isExporting ? 'GERANDO PDF...' : 'EXPORTAR RELATÓRIO'}
                </button>

                {exportOpen && (
                  <div style={cardStyle} className="absolute right-0 top-full mt-2 w-full border rounded-lg shadow-xl z-50 overflow-hidden">
                    <button
                      onClick={() => handleExport('selecionada')}
                      className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-emerald-900/50 border-b border-[#0e3829] uppercase tracking-wider transition-colors"
                    >
                      BACIA SELECIONADA
                    </button>
                    <button
                      onClick={() => handleExport('todas')}
                      className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-emerald-900/50 uppercase tracking-wider transition-colors"
                    >
                      TODAS AS BACIAS
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* MAPA INTERATIVO */}
            <div style={cardStyle} className="border rounded-lg p-2 flex-1 min-h-[450px] flex flex-col">
              <MapaRS
                estacoes={estacoes}
                estacaoSelecionadaCodigo={estacaoAtual.codigo}
                onSelectEstacao={handleSelectEstacaoByCodigo}
                center={[-29.80, -53.20]}
                zoom={6.7}
                alwaysShowTooltips={true}
                autoFitBounds={false}
              />
            </div>

          </div>

        </div>
      </div>

      {/* RODAPÉ */}
      <footer className="mt-8 border-t border-[#0e3829] pt-4 text-center">
        <p className="text-xs text-emerald-500/60">
          Desenvolvido por <span className="text-emerald-300 font-medium">Laudecir Jr. Cardoso</span> | SAMH — {new Date().getFullYear()}
        </p>
      </footer>
    </main>
  );
}