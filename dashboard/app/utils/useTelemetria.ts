'use client';

import { useState, useEffect } from 'react';
import { EstacaoData, ESTACOES } from '../baciasConfig';

export function useTelemetria() {
  const [estacoes, setEstacoes] = useState<EstacaoData[]>(ESTACOES);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchDados = async () => {
    try {
      const res = await fetch('/api/v1/stations', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setEstacoes(data);
      }
    } catch (err) {
      console.error('Erro na sincronização telemétrica:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDados();
    // Atualiza em tempo real a cada 30 segundos
    const interval = setInterval(fetchDados, 30000);
    return () => clearInterval(interval);
  }, []);

  return { estacoes, loading, refetch: fetchDados };
}