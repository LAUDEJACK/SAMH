'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';

export default function OrientacoesPage() {
  const [mounted, setMounted] = useState(false);
  const [lendo, setLendo] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Cancela a fala se o usuário navegar para fora da página
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!mounted) return null;

  // Função para ler o conteúdo da página em voz alta (Web Speech API)
  const alternarLeituraVoz = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      alert('O seu navegador não suporta a síntese de voz nativa.');
      return;
    }

    if (lendo) {
      window.speechSynthesis.cancel();
      setLendo(false);
    } else {
      window.speechSynthesis.cancel(); // Limpa leituras anteriores

      const textoParaLer = `
        Página de Orientações de Emergência do Sistema Automatizado de Monitoramento Hidrológico.
        
        Seção 1: Números de Emergência Rápida.
        Defesa Civil: número 199. Indicado para evacuação, alertas de deslizamento e riscos urbanos.
        CVV Centro de Valorização da Vida: número 188. Apoio emocional e prevenção do suicídio gratuito 24 horas.
        Bombeiros: número 193. Pessoas ilhadas, resgate aquático e incêndios.
        SAMU: número 192. Urgências médicas, ferimentos graves e afogamentos.
        Polícia Militar: número 190. Segurança patrimonial e interdição de vias.

        Seção 2: Significados dos Níveis de Alerta.
        Nível 1 Verde: Situação normal ou observação. Chuvas leves normais da estação.
        Nível 2 Amarelo: Estado de atenção. Previsão de chuvas moderadas a fortes e rios em elevação.
        Nível 3 Laranja: Estado de alerta. Risco elevado de grandes inundações e enxurradas nas próximas horas.
        Nível 4 Vermelho: Emergência e inundação severa. Inundação em curso ou extremamente iminente. Evacuação imediata recomendada.

        Seção 3: Mochila de Emergência Checklist.
        Verifique se já possui preparados: Documentos pessoais essenciais em saco plástico impermeável, garrafas de água potável, alimentos não perecíveis, lanterna com pilhas extras, medicamentos de uso contínuo e kit de primeiros socorros, carregador portátil para o telemóvel, muda de roupa leve, capa de chuva e apito de emergência.
      `;

      const utterance = new SpeechSynthesisUtterance(textoParaLer);
      utterance.lang = 'pt-BR';
      utterance.rate = 1.0; // Velocidade normal da fala

      utterance.onend = () => setLendo(false);
      utterance.onerror = () => setLendo(false);

      setLendo(true);
      window.speechSynthesis.speak(utterance);
    }
  };

  const checklistItens = [
    "Documentos pessoais essenciais (em saco plástico impermeável)",
    "Garrafas de água potável (pelo menos 2L por pessoa)",
    "Alimentos não perecíveis (enlatados, barras de cereal, biscoitos)",
    "Lanterna + pilhas extras ou lanterna com carregamento solar",
    "Medicamentos de uso contínuo + Kit de primeiros socorros",
    "Carregador portátil (Power Bank) para o celular",
    "Muda de roupa leve, capa de chuva e apito de emergência"
  ];

  return (
    <main
      role="main"
      style={{ backgroundColor: '#03120c', minHeight: '100vh', color: '#f8fafc', padding: '1.5rem 2rem' }}
    >
      <style jsx global>{`
        @keyframes pulseGlow {
          0% {
            box-shadow: 0 0 15px rgba(220, 38, 38, 0.4), inset 0 0 10px rgba(255, 255, 255, 0.1);
          }
          50% {
            box-shadow: 0 0 35px rgba(239, 68, 68, 0.85), inset 0 0 15px rgba(255, 255, 255, 0.25);
          }
          100% {
            box-shadow: 0 0 15px rgba(220, 38, 38, 0.4), inset 0 0 10px rgba(255, 255, 255, 0.1);
          }
        }
        .emergency-pulse-card {
          animation: pulseGlow 2s infinite ease-in-out;
        }
        /* Foco visível para navegação por teclado */
        a:focus, button:focus {
          outline: 3px solid #38bdf8 !important;
          outline-offset: 2px;
        }
      `}</style>

      <div style={{ width: '100%', margin: '0 auto' }}>

        {/* BARRA SUPERIOR / SAMH LOGO E BOTÕES DE AÇÃO */}
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', paddingBottom: '0.75rem', borderBottom: '1px solid #0e3829' }}>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', margin: 0 }}>SAMH</h1>
            <p style={{ fontSize: '0.75rem', color: '#6ee7b7', opacity: 0.6, margin: 0 }}>Sistema Automatizado de Monitoramento Hidrológico</p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {/* BOTÃO DE RECURSO SONORO / ACESSIBILIDADE */}
            <button
              onClick={alternarLeituraVoz}
              aria-label={lendo ? "Parar leitura por voz das orientações" : "Ouvir orientações de emergência em voz alta"}
              style={{
                backgroundColor: lendo ? '#b91c1c' : '#047857',
                border: '1px solid #0e3829',
                color: '#ffffff',
                padding: '0.5rem 1rem',
                borderRadius: '0.5rem',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'all 0.2s'
              }}
            >
              {lendo ? '⏹️ PARAR ÁUDIO' : '🔊 OUVIR PÁGINA'}
            </button>

            <Link
              href="/"
              aria-label="Voltar para a página principal do painel"
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                color: '#6ee7b7',
                padding: '0.5rem 1.25rem',
                borderRadius: '0.5rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                textDecoration: 'none',
                transition: 'all 0.2s'
              }}
            >
              ← VOLTAR AO PAINEL
            </Link>
          </div>
        </header>

        {/* 2. NÚMEROS DE EMERGÊNCIA (5 COLUNAS) */}
        <section aria-labelledby="titulo-emergencia" style={{ marginBottom: '2.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h2 id="titulo-emergencia" style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span aria-hidden="true" style={{ color: '#ef4444' }}>📞</span> NÚMEROS DE EMERGÊNCIA RÁPIDA
              </h2>
              <p style={{ color: '#64748b', fontSize: '0.75rem', margin: '0.15rem 0 0 0' }}>
                Toque no botão para realizar a chamada de emergência. Utiliza o leitor por voz nativo.
              </p>
            </div>
            <span
              style={{
                backgroundColor: '#072017',
                color: '#6ee7b7',
                fontSize: '0.7rem',
                padding: '0.3rem 0.75rem',
                borderRadius: '9999px',
                border: '1px solid #0e3829'
              }}
            >
              Disponibilidade 24 horas
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gap: '1rem',
              width: '100%'
            }}
          >
            {/* 1. DEFESA CIVIL */}
            <div
              className="emergency-pulse-card"
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderLeft: '4px solid #ef4444',
                borderRadius: '1rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ color: '#f87171', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      DESASTRES
                    </span>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0.15rem 0 0 0' }}>
                      Defesa Civil
                    </h3>
                  </div>
                  <span aria-hidden="true" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '0.3rem 0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}>
                    🛡️
                  </span>
                </div>
                <div style={{ fontSize: '2.3rem', fontWeight: 900, fontFamily: 'monospace', color: '#ef4444', margin: '0.4rem 0' }}>
                  199
                </div>
                <p style={{ color: '#e2e8f0', fontSize: '0.95rem', margin: '0 0 1rem 0', lineHeight: 1.45, fontWeight: 500 }}>
                  Evacuação, alertas de deslizamento e riscos urbanos.
                </p>
              </div>
              <div>
                <a
                  href="tel:199"
                  aria-label="Ligar para a Defesa Civil no número 199"
                  style={{
                    display: 'block',
                    width: '100%',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    padding: '0.6rem',
                    borderRadius: '0.4rem',
                    textDecoration: 'none'
                  }}
                >
                  📞 Ligar
                </a>
              </div>
            </div>

            {/* 2. CVV / APOIO EMOCIONAL */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderLeft: '4px solid #10b981',
                borderRadius: '1rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ color: '#34d399', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      APOIO EMOCIONAL
                    </span>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0.15rem 0 0 0' }}>
                      CVV
                    </h3>
                  </div>
                  <span aria-hidden="true" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.3rem 0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}>
                    💚
                  </span>
                </div>
                <div style={{ fontSize: '2.3rem', fontWeight: 900, fontFamily: 'monospace', color: '#34d399', margin: '0.4rem 0' }}>
                  188
                </div>
                <p style={{ color: '#e2e8f0', fontSize: '0.95rem', margin: '0 0 1rem 0', lineHeight: 1.45, fontWeight: 500 }}>
                  Prevenção do suicídio e apoio emocional gratuito 24h.
                </p>
              </div>
              <div>
                <a
                  href="tel:188"
                  aria-label="Ligar para o Centro de Valorização da Vida no número 188"
                  style={{
                    display: 'block',
                    width: '100%',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    padding: '0.6rem',
                    borderRadius: '0.4rem',
                    textDecoration: 'none'
                  }}
                >
                  📞 Ligar
                </a>
              </div>
            </div>

            {/* 3. BOMBEIROS */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderLeft: '4px solid #10b981',
                borderRadius: '1rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ color: '#34d399', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      RESGATE
                    </span>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0.15rem 0 0 0' }}>
                      Bombeiros
                    </h3>
                  </div>
                  <span aria-hidden="true" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.3rem 0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}>
                    🧯
                  </span>
                </div>
                <div style={{ fontSize: '2.3rem', fontWeight: 900, fontFamily: 'monospace', color: '#34d399', margin: '0.4rem 0' }}>
                  193
                </div>
                <p style={{ color: '#e2e8f0', fontSize: '0.95rem', margin: '0 0 1rem 0', lineHeight: 1.45, fontWeight: 500 }}>
                  Pessoas ilhadas, resgate aquático e incêndios.
                </p>
              </div>
              <div>
                <a
                  href="tel:193"
                  aria-label="Ligar para os Bombeiros no número 193"
                  style={{
                    display: 'block',
                    width: '100%',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    padding: '0.6rem',
                    borderRadius: '0.4rem',
                    textDecoration: 'none'
                  }}
                >
                  📞 Ligar
                </a>
              </div>
            </div>

            {/* 4. SAMU */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderLeft: '4px solid #10b981',
                borderRadius: '1rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ color: '#34d399', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      MÉDICO
                    </span>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0.15rem 0 0 0' }}>
                      SAMU
                    </h3>
                  </div>
                  <span aria-hidden="true" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.3rem 0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}>
                    🚑
                  </span>
                </div>
                <div style={{ fontSize: '2.3rem', fontWeight: 900, fontFamily: 'monospace', color: '#34d399', margin: '0.4rem 0' }}>
                  192
                </div>
                <p style={{ color: '#e2e8f0', fontSize: '0.95rem', margin: '0 0 1rem 0', lineHeight: 1.45, fontWeight: 500 }}>
                  Urgências médicas, ferimentos graves e afogamentos.
                </p>
              </div>
              <div>
                <a
                  href="tel:192"
                  aria-label="Ligar para o SAMU no número 192"
                  style={{
                    display: 'block',
                    width: '100%',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    padding: '0.6rem',
                    borderRadius: '0.4rem',
                    textDecoration: 'none'
                  }}
                >
                  📞 Ligar
                </a>
              </div>
            </div>

            {/* 5. POLÍCIA MILITAR */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderLeft: '4px solid #10b981',
                borderRadius: '1rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ color: '#34d399', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      SEGURANÇA
                    </span>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0.15rem 0 0 0' }}>
                      Polícia Militar
                    </h3>
                  </div>
                  <span aria-hidden="true" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.3rem 0.4rem', borderRadius: '0.4rem', fontSize: '0.85rem' }}>
                    🚓
                  </span>
                </div>
                <div style={{ fontSize: '2.3rem', fontWeight: 900, fontFamily: 'monospace', color: '#34d399', margin: '0.4rem 0' }}>
                  190
                </div>
                <p style={{ color: '#e2e8f0', fontSize: '0.95rem', margin: '0 0 1rem 0', lineHeight: 1.45, fontWeight: 500 }}>
                  Segurança patrimonial e interdição de vias.
                </p>
              </div>
              <div>
                <a
                  href="tel:190"
                  aria-label="Ligar para a Polícia Militar no número 190"
                  style={{
                    display: 'block',
                    width: '100%',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    textAlign: 'center',
                    padding: '0.6rem',
                    borderRadius: '0.4rem',
                    textDecoration: 'none'
                  }}
                >
                  📞 Ligar
                </a>
              </div>
            </div>

          </div>
        </section>

        {/* 3. SIGNIFICADOS DOS NÍVEIS DE ALERTA */}
        <section aria-labelledby="titulo-alertas" style={{ marginBottom: '2.5rem' }}>
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 id="titulo-alertas" style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span aria-hidden="true" style={{ color: '#f59e0b' }}>⚠️</span> SIGNIFICADOS DOS NÍVEIS DE ALERTA
            </h2>
            <p style={{ color: '#64748b', fontSize: '0.75rem', margin: '0.15rem 0 0 0' }}>
              Entenda as cores de sinalização emitidas pelos órgãos meteorológicos e a atitude requerida em cada uma.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '1.5rem',
              width: '100%'
            }}
          >
            {/* NÍVEL 1: VERDE */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderRadius: '1rem',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ backgroundColor: '#047857', padding: '1.25rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.05em', backgroundColor: 'rgba(0,0,0,0.25)', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' }}>
                    NÍVEL 1
                  </span>
                  <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.3rem 0 0 0' }}>VERDE</h3>
                  <p style={{ fontSize: '0.8rem', opacity: 0.95, margin: 0 }}>Situação Normal / Observação</p>
                </div>
                <span aria-hidden="true" style={{ fontSize: '1.75rem' }}>✅</span>
              </div>
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1, justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#34d399', letterSpacing: '0.05em', display: 'block', marginBottom: '0.4rem' }}>
                    O QUE SIGNIFICA:
                  </span>
                  <p style={{ fontSize: '1.05rem', color: '#e2e8f0', margin: 0, lineHeight: 1.5, fontWeight: 500 }}>
                    Condições meteorológicas estáveis ou chuvas leves normais da estação. Sem riscos imediatos de transbordamento de rios.
                  </p>
                </div>
                <div style={{ backgroundColor: '#03120c', border: '1px solid #0e3829', padding: '1.15rem', borderRadius: '0.75rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#34d399', display: 'block', marginBottom: '0.3rem' }}>
                    👤 Ação Recomendada:
                  </span>
                  <p style={{ fontSize: '0.95rem', color: '#a7f3d0', margin: 0, lineHeight: 1.45, fontWeight: 500 }}>
                    Mantenha calhas limpas e evite jogar lixo nas ruas ou bueiros.
                  </p>
                </div>
              </div>
            </div>

            {/* NÍVEL 2: AMARELO */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderRadius: '1rem',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ backgroundColor: '#d97706', padding: '1.25rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.05em', backgroundColor: 'rgba(0,0,0,0.25)', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' }}>
                    NÍVEL 2
                  </span>
                  <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.3rem 0 0 0' }}>AMARELO</h3>
                  <p style={{ fontSize: '0.8rem', opacity: 0.95, margin: 0 }}>Estado de Atenção</p>
                </div>
                <span aria-hidden="true" style={{ fontSize: '1.75rem' }}>👁️</span>
              </div>
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1, justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fbbf24', letterSpacing: '0.05em', display: 'block', marginBottom: '0.4rem' }}>
                    O QUE SIGNIFICA:
                  </span>
                  <p style={{ fontSize: '1.05rem', color: '#e2e8f0', margin: 0, lineHeight: 1.5, fontWeight: 500 }}>
                    Previsão de chuvas moderadas a fortes contínuas. Rios em elevação e chance de pontos isolados de alagamento urbano.
                  </p>
                </div>
                <div style={{ backgroundColor: '#03120c', border: '1px solid #0e3829', padding: '1.15rem', borderRadius: '0.75rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fbbf24', display: 'block', marginBottom: '0.3rem' }}>
                    👤 Ação Recomendada:
                  </span>
                  <p style={{ fontSize: '0.95rem', color: '#fef08a', margin: 0, lineHeight: 1.45, fontWeight: 500 }}>
                    Fique atento aos boletins da Defesa Civil. Prepare seu kit de emergência e documentos.
                  </p>
                </div>
              </div>
            </div>

            {/* NÍVEL 3: LARANJA */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderRadius: '1rem',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ backgroundColor: '#c2410c', padding: '1.25rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.05em', backgroundColor: 'rgba(0,0,0,0.25)', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' }}>
                    NÍVEL 3
                  </span>
                  <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.3rem 0 0 0' }}>LARANJA</h3>
                  <p style={{ fontSize: '0.8rem', opacity: 0.95, margin: 0 }}>Estado de Alerta</p>
                </div>
                <span aria-hidden="true" style={{ fontSize: '1.75rem' }}>⚠️</span>
              </div>
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1, justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fb923c', letterSpacing: '0.05em', display: 'block', marginBottom: '0.4rem' }}>
                    O QUE SIGNIFICA:
                  </span>
                  <p style={{ fontSize: '1.05rem', color: '#e2e8f0', margin: 0, lineHeight: 1.5, fontWeight: 500 }}>
                    Risco elevado de grandes inundações e enxurradas nas próximas horas. Chuvas volumosas e transbordamento iminente.
                  </p>
                </div>
                <div style={{ backgroundColor: '#03120c', border: '1px solid #0e3829', padding: '1.15rem', borderRadius: '0.75rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fb923c', display: 'block', marginBottom: '0.3rem' }}>
                    👤 Ação Recomendada:
                  </span>
                  <p style={{ fontSize: '0.95rem', color: '#ffedd5', margin: 0, lineHeight: 1.45, fontWeight: 500 }}>
                    Eleve móveis e eletrodomésticos. Moradores de áreas vulneráveis devem se preparar para sair.
                  </p>
                </div>
              </div>
            </div>

            {/* NÍVEL 4: VERMELHO */}
            <div
              style={{
                backgroundColor: '#072017',
                border: '1px solid #0e3829',
                borderRadius: '1rem',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ backgroundColor: '#b91c1c', padding: '1.25rem 1.5rem', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.05em', backgroundColor: 'rgba(0,0,0,0.25)', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' }}>
                    NÍVEL 4
                  </span>
                  <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.3rem 0 0 0' }}>VERMELHO</h3>
                  <p style={{ fontSize: '0.8rem', opacity: 0.95, margin: 0 }}>Emergência / Inundação Severa</p>
                </div>
                <span aria-hidden="true" style={{ fontSize: '1.75rem' }}>☠️</span>
              </div>
              <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1, justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#f87171', letterSpacing: '0.05em', display: 'block', marginBottom: '0.4rem' }}>
                    O QUE SIGNIFICA:
                  </span>
                  <p style={{ fontSize: '1.05rem', color: '#e2e8f0', margin: 0, lineHeight: 1.5, fontWeight: 500 }}>
                    Inundação em curso ou extremamente iminente. Grande risco à vida e destruição de infraestruturas.
                  </p>
                </div>
                <div style={{ backgroundColor: '#03120c', border: '1px solid #0e3829', padding: '1.15rem', borderRadius: '0.75rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#f87171', display: 'block', marginBottom: '0.3rem' }}>
                    👤 Ação Recomendada:
                  </span>
                  <p style={{ fontSize: '0.95rem', color: '#fecaca', margin: 0, lineHeight: 1.45, fontWeight: 700 }}>
                    Evacuação imediata! Vá para locais altos ou abrigos seguros. Desligue a energia elétrica.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </section>

        {/* 4. MOCHILA DE EMERGÊNCIA (CHECKLIST) */}
        <section aria-labelledby="titulo-mochila" style={{ marginBottom: '2rem' }}>
          <div
            style={{
              backgroundColor: '#072017',
              border: '1px solid #0e3829',
              borderRadius: '1rem',
              padding: '1.75rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #0e3829', paddingBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span aria-hidden="true" style={{ backgroundColor: '#dc2626', color: '#ffffff', padding: '0.4rem 0.6rem', borderRadius: '0.5rem', fontSize: '1.1rem' }}>🧰</span>
                <h2 id="titulo-mochila" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ffffff', margin: 0, letterSpacing: '0.03em' }}>
                  MOCHILA DE EMERGÊNCIA (CHECKLIST)
                </h2>
              </div>
              <span style={{ backgroundColor: '#03120c', color: '#38bdf8', border: '1px solid #0e3829', fontSize: '0.85rem', fontWeight: 700, padding: '0.35rem 0.9rem', borderRadius: '9999px' }}>
                7/7 itens
              </span>
            </div>

            <p style={{ color: '#94a3b8', fontSize: '0.95rem', marginBottom: '1.5rem', margin: '0 0 1.5rem 0' }}>
              Marque os itens que você já deixou preparados em um local de fácil acesso na sua casa:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {checklistItens.map((item, index) => (
                <div
                  key={index}
                  style={{
                    backgroundColor: '#03120c',
                    border: '1px solid #0e3829',
                    borderRadius: '0.75rem',
                    padding: '1.1rem 1.35rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem'
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: '1.25rem', color: '#34d399' }}>✅</span>
                  <span style={{ fontSize: '1.05rem', color: '#f8fafc', fontWeight: 500, lineHeight: 1.4 }}>
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

      </div>

      {/* RODAPÉ DO SISTEMA */}
      <footer role="contentinfo" style={{ marginTop: '3rem', borderTop: '1px solid #0e3829', paddingTop: '1.25rem', textAlign: 'center' }}>
        <p style={{ fontSize: '0.8rem', color: '#6ee7b7', margin: 0 }}>
          Desenvolvido por Laudecir Jr. Cardoso | SAMH — 2026
        </p>
      </footer>
    </main>
  );
}