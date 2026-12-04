import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Renders the monthly report table (no API or database calls).
//   node scripts/check-monthly-report.mjs                               built-in example (node 153, October 2026)
//   node scripts/check-monthly-report.mjs report.json [pdf-rows.json]  a stored report as returned by
//       GET /meses/{mes} ({"data": …}); with the PDF rows (MonthlyReportPdf::rows) every node's cells on screen
//       must be exactly the PDF's.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { MonthlyReportTable } = await server.ssrLoadModule('/src/private/reporteMensual/components/OrionMonthlyAvailability.tsx');
  const [reportFile, pdfFile] = process.argv.slice(2);
  const report = reportFile ? JSON.parse(readFileSync(reportFile, 'utf8')).data : example();
  const html = renderToStaticMarkup(createElement(MonthlyReportTable, { report, calculo: report.calculo }));

  // Header says what the columns are.
  assert.match(html, /Disponibilidad por día/);
  assert.doesNotMatch(html, /Columnas 1 a|<dt>Fuente<\/dt>/);
  assert.match(html, /Disponibilidad mensual/);

  // Every node row: the text of each cell after «Nodo».
  const strip = cell => cell.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  const rows = new Map();
  for (const [, id, body] of html.matchAll(/<tr data-node="(\d+)">(.*?)<\/tr>/g)) {
    rows.set(Number(id), [...body.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m => strip(m[1])).slice(3));
  }
  assert.equal(rows.size, report.nodos.length, 'one row per node');

  const n153 = rows.get(153);
  if (report.mes === '2026-10' && n153) {
    assert.deepEqual(n153.slice(0, 20), Array(20).fill(''), 'days 1-20: 100 % availability shown blank');
    assert.equal(n153[20], '55.7', 'day 21');
    assert.deepEqual(n153.slice(21, 31), Array(10).fill('0.0'), 'days 22-31: 0 % availability');
    assert.equal(n153[31], '66.315%', 'monthly availability');
    console.log('OK   pantalla, nodo 153 (2026-10): 100 % en blanco ×20, 55.7, 0.0 ×10, mensual 66.315 %');
  }
  if (pdfFile) {
    const pdf = JSON.parse(readFileSync(pdfFile, 'utf8')).filter(r => r.node_id !== null);
    assert.equal(pdf.length, rows.size, 'same nodes on screen and in the PDF');
    for (const r of pdf) assert.deepEqual(rows.get(r.node_id), r.values.slice(3), `node ${r.node_id}: screen = PDF`);
    console.log(`OK   pantalla = PDF en ${pdf.length} nodos × ${report.dias_mes + 1} columnas (${report.mes})`);
  }
  console.log('Comprobación del reporte mensual: correcta.');
} finally {
  await server.close();
}

function example() {
  const caida = {};
  for (let d = 1; d <= 31; d++) caida[d] = d <= 20 ? '0.000' : d === 21 ? '44.220' : '100.000';
  const node = { node_id: 153, nombre: 'SITE', area: 'CERT', grupo: 'SITE', estado: 'con_datos', registros: 50, disponibilidad: '66.315', caida_por_dia: caida };
  const summary = nivel => ({ orden: 0, nivel, area: nivel === 'GENERAL' ? null : 'CERT', grupo: nivel === 'GRUPO' ? 'SITE' : null, total_nodos: 1, con_datos: 1, sin_datos: 0, disponibilidad: '66.315', caida_por_dia: caida });
  return {
    mes: '2026-10', dias_mes: 31, mes_en_curso: false, estado_mes: 'cerrado', provisional: false, fuente: 'Orion.ResponseTime', version: 'disp-mensual-v2',
    solicitud: null, ultimo_fallo: null,
    calculo: { id: 1, fin: null, hash: 'x', integridad_verificada: true, registros: 50, advertencias: [],
      periodo: { local_desde: '2026-10-01 00:00:00', local_hasta: '2026-11-01 00:00:00', local_fin_mes: '2026-11-01 00:00:00', utc_desde: '', utc_hasta: '' },
      conteos: { total: 1, con_datos: 1, sin_datos: 0 } },
    dias: Array.from({ length: 31 }, (_, i) => ({ dia: i + 1, estado: 'completo' })),
    resumen: [{ ...summary('GENERAL') }, { ...summary('AREA'), orden: 1 }, { ...summary('GRUPO'), orden: 2 }],
    nodos: [node],
  };
}
