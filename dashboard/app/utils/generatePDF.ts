import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface EstacaoData {
  codigo: string;
  nome: string;
  rio: string;
  cotaObs: number | null;
  cotaPrev: number | null;
  cotaAlerta: number;
  cotaInundacao: number;
  lat: number;
  lon: number;
}

// Helper para capturar elemento HTML com html2canvas de forma segura
async function captureElementToCanvas(element: HTMLElement) {
  try {
    const html2canvas = (await import('html2canvas')).default;
    return await html2canvas(element, {
      scale: 2,
      backgroundColor: '#072017',
      useCORS: true,
      logging: false,
    });
  } catch (err) {
    console.warn('Falha ao converter elemento em imagem canvas:', err);
    return null;
  }
}

// -------------------------------------------------------------
// 1. GERAR RELATÓRIO DE UMA BACIA SELECIONADA (COM GRÁFICOS)
// -------------------------------------------------------------
export async function generateSingleReportPDF(
  estacao: EstacaoData,
  graficoHojeElement: HTMLElement | null,
  grafico30DiasElement: HTMLElement | null
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Cabeçalho Escuro
  doc.setFillColor(7, 32, 23); // #072017
  doc.rect(0, 0, pageWidth, 35, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(`SAMH — Relatório da Bacia: ${estacao.nome.toUpperCase()}`, 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 225, 215);
  const dataAtual = new Date().toLocaleString('pt-BR');
  doc.text(`Gerado em: ${dataAtual} | Rio: ${estacao.rio} | Código: ${estacao.codigo}`, 14, 27);

  // Status da Estação
  let status = 'NORMAL';
  if (estacao.cotaObs !== null) {
    if (estacao.cotaObs >= estacao.cotaInundacao) {
      status = 'INUNDAÇÃO';
    } else if (estacao.cotaObs >= estacao.cotaAlerta) {
      status = 'ALERTA';
    }
  }

  // Tabela de Dados
  autoTable(doc, {
    startY: 42,
    head: [['Código', 'Estação', 'Rio / Bacia', 'Cota Obs.', 'Cota Prev.', 'Alerta', 'Inundação', 'Status']],
    body: [
      [
        estacao.codigo,
        estacao.nome,
        estacao.rio,
        estacao.cotaObs !== null ? `${estacao.cotaObs.toFixed(2)} m` : '-',
        estacao.cotaPrev !== null ? `${estacao.cotaPrev.toFixed(2)} m` : '-',
        `${estacao.cotaAlerta.toFixed(2)} m`,
        `${estacao.cotaInundacao.toFixed(2)} m`,
        status,
      ],
    ],
    theme: 'striped',
    headStyles: {
      fillColor: [7, 32, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    styles: { fontSize: 8.5, cellPadding: 3 },
    columnStyles: { 7: { fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        if (status === 'INUNDAÇÃO') data.cell.styles.textColor = [220, 38, 38];
        else if (status === 'ALERTA') data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [16, 185, 129];
      }
    },
  });

  let currentY = (doc as any).lastAutoTable.finalY + 10;

  // Renderizar Gráfico 1: Hoje
  if (graficoHojeElement) {
    const canvas1 = await captureElementToCanvas(graficoHojeElement);
    if (canvas1) {
      const imgData1 = canvas1.toDataURL('image/png');
      const imgWidth = pageWidth - 28;
      const imgHeight = (canvas1.height * imgWidth) / canvas1.width;

      doc.addImage(imgData1, 'PNG', 14, currentY, imgWidth, imgHeight);
      currentY += imgHeight + 8;
    }
  }

  // Renderizar Gráfico 2: 30 Dias
  if (grafico30DiasElement) {
    const canvas2 = await captureElementToCanvas(grafico30DiasElement);
    if (canvas2) {
      const imgData2 = canvas2.toDataURL('image/png');
      const imgWidth = pageWidth - 28;
      const imgHeight = (canvas2.height * imgWidth) / canvas2.width;

      if (currentY + imgHeight > pageHeight - 15) {
        doc.addPage();
        currentY = 20;
      }

      doc.addImage(imgData2, 'PNG', 14, currentY, imgWidth, imgHeight);
    }
  }

  // Rodapé em todas as páginas
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text('Laudecir Jr. Cardoso | SAMH — 2026', pageWidth / 2, pageHeight - 10, {
      align: 'center',
    });
  }

  doc.save(`SAMH_Relatorio_${estacao.nome}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// -------------------------------------------------------------
// 2. GERAR RELATÓRIO GERAL (TODAS AS BACIAS)
// -------------------------------------------------------------
export async function generateAllStationsReportPDF(estacoes: EstacaoData[]) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Cabeçalho Escuro
  doc.setFillColor(7, 32, 23);
  doc.rect(0, 0, pageWidth, 35, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('SAMH — Relatório Geral de Todas as Bacias', 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(200, 225, 215);
  const dataAtual = new Date().toLocaleString('pt-BR');
  doc.text(`Gerado em: ${dataAtual} | Total de Estações: ${estacoes.length}`, 14, 27);

  const tableRows = estacoes.map((e) => {
    let status = 'NORMAL';
    if (e.cotaObs !== null) {
      if (e.cotaObs >= e.cotaInundacao) {
        status = 'INUNDAÇÃO';
      } else if (e.cotaObs >= e.cotaAlerta) {
        status = 'ALERTA';
      }
    }

    return [
      e.codigo,
      e.nome,
      e.rio,
      e.cotaObs !== null ? `${e.cotaObs.toFixed(2)} m` : '-',
      e.cotaPrev !== null ? `${e.cotaPrev.toFixed(2)} m` : '-',
      `${e.cotaAlerta.toFixed(2)} m`,
      `${e.cotaInundacao.toFixed(2)} m`,
      status,
    ];
  });

  autoTable(doc, {
    startY: 45,
    head: [['Código', 'Estação', 'Rio / Bacia', 'Cota Obs.', 'Cota Prev.', 'Alerta', 'Inundação', 'Status']],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [7, 32, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    styles: { fontSize: 8.5, cellPadding: 3 },
    columnStyles: { 7: { fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const val = data.cell.raw;
        if (val === 'INUNDAÇÃO') data.cell.styles.textColor = [220, 38, 38];
        else if (val === 'ALERTA') data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [16, 185, 129];
      }
    },
  });

  // Rodapé em todas as páginas
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text('Laudecir Jr. Cardoso | SAMH — 2026', pageWidth / 2, pageHeight - 10, {
      align: 'center',
    });
  }

  doc.save(`SAMH_Relatorio_Geral_Bacias_${new Date().toISOString().slice(0, 10)}.pdf`);
}