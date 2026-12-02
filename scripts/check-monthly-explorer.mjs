import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// Checks the principal monthly report page (no API or database calls): filter levels, the rows handed to Recharts
// (gaps, availability = 100 − caída), the zoomed vertical scale, the ranking and the detail table.
// Recharts draws its lines only in the browser, so lines are counted through the ranking and the chart rows.
//   node scripts/check-monthly-explorer.mjs              built-in examples
//   node scripts/check-monthly-explorer.mjs report.json  also a stored report as returned by GET /meses/{mes} ({"data": …})
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { MonthlyExplorer } = await server.ssrLoadModule('/src/private/servicios/OrionMonthlyExplorer.tsx');
  const { buildView, chartRows, zoomedScale, zoomScales, FULL_SCALE, readContext, writeContext } = await server.ssrLoadModule('/src/private/servicios/monthlyExplorer.ts');
  const render = (report, asked) => renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(MonthlyExplorer, { report, asked, navigate: () => undefined })));
  const rowKinds = html => [...html.matchAll(/<tr class="is-(area|group|node)"/g)].map(m => m[1]);
  const ranking = html => (html.split('class="omx-ranking"')[1] ?? '').split('</ol>')[0].match(/<li[ >]/g)?.length ?? 0;
  const dayColumns = html => [...html.matchAll(/<span class="omx-sr">Día <\/span>(\d+)<\/th>/g)].map(m => Number(m[1]));

  // 1) All areas: one line per area; table = purple area rows only.
  const r = example('2026-10', 31);
  let html = render(r, {});
  assert.equal(buildView(r, {}).series.length, 2); assert.equal(ranking(html), 2, 'level 1: one ranking entry per area');
  assert.deepEqual(rowKinds(html), ['area', 'area'], 'level 1: only area rows');
  assert.match(html, /<option value="" selected="">Todas las áreas<\/option>/);
  assert.match(html, /Elige primero un grupo/);
  assert.match(html, /88\.888%/, 'monthly value from the API, not an average');
  assert.match(html, /href="\/servicios\/orion\/reporte-mensual-general\?mes=2026-10"[^>]*>Ver reporte general completo<\/a>/);
  console.log('OK   nivel 1: una línea por área, tabla solo con filas de área, mensual = valor del API');

  // 2) An area: «Todos los grupos», one line per group; table = blue group rows only.
  html = render(r, { area: 'CERT' });
  assert.equal(ranking(html), 2); assert.deepEqual(rowKinds(html), ['group', 'group']);
  assert.match(html, /<option value="" selected="">Todos los grupos<\/option>/);
  assert.doesNotMatch(html, /RED-NORTE/);
  console.log('OK   nivel 2: «Todos los grupos», una línea por grupo del área, tabla solo con filas de grupo');

  // 3) Area + group: one line per node; table = area, group, nodes.
  html = render(r, { area: 'CERT', group: 'SITE' });
  assert.equal(ranking(html), 3); assert.deepEqual(rowKinds(html), ['area', 'group', 'node', 'node', 'node']);
  assert.match(html, /omx-chart-card[^>]*>\s*<div class="omd-filters"/);
  assert.match(html, /Todos los nodos/);
  const switched = buildView(r, { area: 'RED', group: 'SITE' });
  assert.equal(switched.context.group, undefined); assert.equal(switched.level, 'grupos');
  console.log('OK   nivel 3: una línea por nodo, tabla área → grupo → nodos; al cambiar de área el grupo se reinicia');

  // Selecting a node narrows the chart and detail; changing group clears a stale node.
  const selectedNode = buildView(r, { area: 'CERT', group: 'SITE', node: 2 });
  assert.equal(selectedNode.series.length, 1);
  assert.deepEqual(selectedNode.rows.map(row => row.kind), ['area', 'group', 'node']);
  assert.equal(selectedNode.nodes.length, 3, 'selector still offers all nodes of the group');
  assert.equal(selectedNode.context.node, 2);
  const nodeHtml = render(r, { area: 'CERT', group: 'SITE', node: 2 });
  assert.equal(ranking(nodeHtml), 1);
  assert.match(nodeHtml, /<option value="2" selected="">/);
  assert.deepEqual(readContext(writeContext(r.mes, { area: 'CERT', group: 'SITE', node: 2 })), { area: 'CERT', group: 'SITE', node: 2 });
  const changedGroup = buildView(r, { area: 'CERT', group: 'LAB', node: 2 });
  assert.equal(changedGroup.context.node, undefined);
  assert.equal(changedGroup.series.length, 1);
  console.log('OK   selector de nodo: pide grupo, muestra todos o un nodo y restablece un nodo ajeno al cambiar de grupo');

  // Rows handed to Recharts: availability = 100 − caída; null stays null (a gap, connectNulls=false), never 0.
  const v = buildView(r, { area: 'CERT', group: 'SITE' });
  const rows = chartRows(v.series, r.dias_mes);
  assert.equal(rows.length, 31); assert.equal(rows[10].s1, 55.78); assert.equal(rows[9].s1, null); assert.equal(rows[0].s0, 100);
  assert.ok(rows.every(row => row.s2 === null), 'node without data: only nulls');
  assert.match(html, /<strong>s\/d<\/strong>/);
  console.log('OK   datos de la gráfica: 100 − caída (44.220 → 55.78), día null = hueco, nodo sin datos sin línea');

  // Zoomed vertical scale: from a round value a little under the lowest visible day, up to 100 %.
  const scale = zoomedScale(v.series);
  assert.deepEqual([scale.lower, scale.ticks.at(-1), scale.zoomed], [50, 100, true]);
  assert.ok(scale.lower < 55.78 && 55.78 - scale.lower < 10, 'small margin under the lowest value');
  assert.match(html, /Escala: <strong>50–100%<\/strong>/);
  assert.match(html, /aria-label="Acercar gráfica"/); assert.match(html, /aria-label="Alejar gráfica"/);
  assert.deepEqual(zoomScales(v.series).map(level => level.lower), [0, 50]);
  const high = zoomedScale([{ points: [{ value: 92311 }, { value: 100000 }, { value: null }] }]);
  assert.deepEqual([high.lower, high.ticks], [90, [90, 92, 94, 96, 98, 100]]);
  const safeSteps = zoomScales([{ points: [{ value: 92311 }, { value: 100000 }, { value: null }] }]);
  assert.deepEqual(safeSteps.map(level => level.lower), [0, 20, 60, 80, 90]);
  assert.ok(safeSteps.every(level => level.lower < 92.311 && level.ticks.at(-1) === 100));
  const all100 = zoomedScale([{ points: [{ value: 100000 }] }]);
  assert.ok(all100.lower > 99 && all100.lower < 100 && all100.ticks.at(-1) === 100);
  assert.equal(zoomedScale([{ points: [{ value: 3000 }] }]), null, 'lowest near 0 %: full scale');
  assert.equal(zoomedScale([{ points: [{ value: null }] }]), null, 'no data: full scale');
  assert.deepEqual(FULL_SCALE.ticks, [0, 25, 50, 75, 100]);
  const zeroDay = example('2026-10', 31); zeroDay.resumen[2].caida_por_dia['3'] = '100.000';
  const zeroHtml = render(zeroDay, { area: 'CERT' });
  assert.match(zeroHtml, /aria-label="Acercar gráfica"[^>]*disabled=""/);
  assert.match(zeroHtml, /aria-label="Alejar gráfica"[^>]*disabled=""/);
  assert.match(html, /Línea interrumpida: día sin datos/);
  assert.doesNotMatch(render(r, { area: 'CERT', group: 'LAB' }), /Línea interrumpida: día sin datos/);
  console.log('OK   escala: ampliada bajo el menor valor (55.78 → 50–100, 92.311 → 90–100), completa si hay 0% o no hay datos');

  // Months of different length.
  for (const [mes, days] of [['2026-02', 28], ['2028-02', 29], ['2026-11', 30], ['2026-12', 31]]) {
    const report = example(mes, days);
    assert.deepEqual(dayColumns(render(report, {})), Array.from({ length: days }, (_, i) => i + 1), `${mes}: ${days} columns`);
    assert.equal(chartRows(buildView(report, {}).series, days).length, days);
  }
  console.log('OK   meses de 28, 29, 30 y 31 días: una fila de gráfica y una columna por día');

  // Month in progress.
  const live = example('2026-12', 31, 2);
  html = render(live, {});
  assert.match(html, /Día en curso: valor parcial/); assert.match(html, /Zona gris: días que aún no transcurren/);
  assert.equal(chartRows(buildView(live, {}).series, 31)[5].s0, null, 'future day: no point');
  console.log('OK   mes en curso: día en curso y días futuros indicados; días futuros sin punto');

  // Changing the month: an area missing from the new month falls back to all areas.
  const other = example('2026-09', 30);
  other.resumen = other.resumen.filter(s => s.area !== 'CERT');
  other.nodos = other.nodos.filter(n => n.area !== 'CERT');
  html = render(other, { area: 'CERT', group: 'SITE' });
  assert.match(html, /no existe en septiembre 2026/); assert.deepEqual(rowKinds(html), ['area']);
  console.log('OK   cambio de mes: área inexistente → aviso y todas las áreas');

  // PDF export dialog: scope choice (no request here; the API validates and renders).
  const pdf = await server.ssrLoadModule('/src/private/servicios/monthlyPdfExport.ts');
  const twin = example('2026-11', 30);
  twin.resumen.push({ ...twin.resumen[5], orden: 7, nivel: 'AREA', area: null, grupo: null }, { ...twin.resumen[5], orden: 8, nivel: 'GRUPO', area: null, grupo: 'SITE' });
  twin.nodos.push({ ...twin.nodos[4], node_id: 9, nombre: null, area: null, grupo: 'SITE' });
  assert.deepEqual(pdf.initialSelection(), { type: 'general', area: '', group: '', node: '', charts: true }, 'default: whole report with charts');
  assert.equal(pdf.selectionSummary(twin, pdf.initialSelection()), 'Noviembre 2026 · Reporte general · Todas las áreas, grupos y nodos · Con gráficas');
  assert.equal(pdf.pdfQuery(twin, pdf.initialSelection()).get('graficas'), '1');
  const chosen = { type: 'nodo', area: '["CERT"]', group: '["SITE"]', node: '2' };
  assert.deepEqual(pdf.changeSelection(chosen, { area: '["RED"]' }), { type: 'nodo', area: '["RED"]', group: '', node: '' }, 'new area clears group and node');
  assert.deepEqual(pdf.changeSelection(chosen, { group: '["LAB"]' }), { type: 'nodo', area: '["CERT"]', group: '["LAB"]', node: '' }, 'new group clears node');
  assert.deepEqual(pdf.changeSelection(chosen, { type: 'area' }), { ...chosen, type: 'area' });
  assert.equal(pdf.missingChoice(twin, { type: 'grupo', area: '["CERT"]', group: '', node: '' }), 'Elige un grupo.');
  assert.equal(pdf.missingChoice(twin, { type: 'nodo', area: '["CERT"]', group: '["SITE"]', node: '' }), 'Elige un nodo.');
  assert.equal(pdf.missingChoice(twin, { type: 'nodo', area: '["CERT"]', group: '["SITE"]', node: '4' }), 'Elige un nodo.', 'node of another group');
  assert.equal(pdf.missingChoice(twin, { type: 'area', area: '', group: '', node: '' }), 'Elige un área.');
  assert.equal(pdf.missingChoice(twin, { type: 'general', area: '', group: '', node: '' }), null);
  assert.equal(pdf.selectionSummary(twin, { type: 'general', area: '', group: '', node: '' }), 'Noviembre 2026 · Reporte general · Todas las áreas, grupos y nodos');
  assert.equal(pdf.selectionSummary(twin, { type: 'area', area: '["CERT"]', group: '', node: '' }), 'Noviembre 2026 · Área CERT · Todos los grupos y nodos');
  assert.equal(pdf.selectionSummary(twin, { type: 'grupo', area: '[null]', group: '["SITE"]', node: '' }), 'Noviembre 2026 · Área Sin área · Grupo SITE · Todos los nodos');
  assert.equal(pdf.selectionSummary(twin, { type: 'nodo', area: '[null]', group: '["SITE"]', node: '9' }), 'Noviembre 2026 · Área Sin área · Grupo SITE · Nodo Nodo sin nombre (#9)');
  // Same group name in two areas and the null area stay distinct.
  assert.deepEqual(pdf.exportOptions(twin, { type: 'nodo', area: '[null]', group: '["SITE"]', node: '' }).nodes.map(n => n.node_id), [9]);
  assert.deepEqual(pdf.exportOptions(twin, { type: 'nodo', area: '["CERT"]', group: '["SITE"]', node: '' }).nodes.map(n => n.node_id), [1, 2, 3]);
  assert.equal(pdf.pdfQuery(twin, { type: 'general', area: '["CERT"]', group: '["SITE"]', node: '2' }).toString(), 'calculo=1', 'general: only the calculation');
  assert.deepEqual(Object.fromEntries(pdf.pdfQuery(twin, { type: 'nodo', area: '[null]', group: '["SITE"]', node: '9' })),
    { calculo: '1', alcance: 'nodo', area: '[null]', grupo: '["SITE"]', nodo: '9' });
  assert.deepEqual(Object.fromEntries(pdf.pdfQuery(twin, { type: 'area', area: '["CERT"]', group: '["SITE"]', node: '2' })), { calculo: '1', alcance: 'area', area: '["CERT"]' }, 'area: no group or node sent');
  assert.throws(() => pdf.pdfQuery(twin, { type: 'grupo', area: '["CERT"]', group: '', node: '' }));
  assert.equal(pdf.pdfQuery(twin, { type: 'general', area: '', group: '', node: '', charts: false }).has('graficas'), false, 'no charts: no parameter');
  assert.deepEqual(Object.fromEntries(pdf.pdfQuery(twin, { type: 'grupo', area: '["CERT"]', group: '["SITE"]', node: '', charts: true })),
    { calculo: '1', graficas: '1', alcance: 'grupo', area: '["CERT"]', grupo: '["SITE"]' });
  assert.equal(pdf.selectionSummary(twin, { type: 'area', area: '["CERT"]', group: '', node: '', charts: true }), 'Noviembre 2026 · Área CERT · Todos los grupos y nodos · Con gráficas');
  assert.equal(pdf.pdfFilename(twin, chosen, 'attachment; filename="disponibilidad-orion-2026-11-nodo-2.pdf"'), 'disponibilidad-orion-2026-11-nodo-2.pdf');
  assert.equal(pdf.pdfFilename(twin, chosen, 'attachment; filename="../x y.pdf"'), 'disponibilidad-orion-2026-11-nodo-2.pdf', 'unsafe header name ignored');
  const explorerPage = readFileSync(new URL('../src/private/servicios/OrionMonthlyExplorer.tsx', import.meta.url), 'utf8');
  const generalPage = readFileSync(new URL('../src/private/servicios/OrionMonthlyAvailability.tsx', import.meta.url), 'utf8');
  assert.ok([explorerPage, generalPage].every(page => page.includes('<MonthlyPdfExportDialog') && page.includes('setExportOpen(true)') && !page.includes('/pdf?')),
    'both pages open the dialog instead of downloading');
  console.log('OK   exportar PDF: general y con gráficas por omisión, cascada área → grupo → nodo, resumen, parámetros y nombre de archivo');

  const file = process.argv[2];
  if (file) {
    const real = JSON.parse(readFileSync(file, 'utf8')).data;
    const areas = real.resumen.filter(s => s.nivel === 'AREA');
    const h1 = render(real, {});
    assert.equal(ranking(h1), areas.length); assert.ok(rowKinds(h1).every(k => k === 'area'));
    const area = areas[0];
    const groups = real.resumen.filter(s => s.nivel === 'GRUPO' && s.area === area.area);
    const h2 = render(real, { area: area.area });
    assert.equal(ranking(h2), groups.length); assert.ok(rowKinds(h2).every(k => k === 'group'));
    if (groups[0]) {
      const nodes = real.nodos.filter(n => n.area === area.area && n.grupo === groups[0].grupo);
      const h3 = render(real, { area: area.area, group: groups[0].grupo });
      assert.equal(ranking(h3), nodes.length); assert.deepEqual(rowKinds(h3), ['area', 'group', ...nodes.map(() => 'node')]);
    }
    const s = zoomedScale(buildView(real, {}).series);
    console.log(`OK   reporte ${real.mes}: ${areas.length} áreas, ${groups.length} grupos en ${area.area ?? 'Sin área'}; escala ${s ? `${s.lower}–100%` : 'completa'}`);
  }
  console.log('Comprobación del reporte mensual: correcta.');
} finally {
  await server.close();
}

/** `today` = day in progress (later days are future); 0 = closed month. */
function example(mes, days, today = 0) {
  const caida = (fn) => Object.fromEntries(Array.from({ length: days }, (_, i) => [String(i + 1), today && i + 1 > today ? null : fn(i + 1)]));
  const full = caida(() => '0.000');
  const gap = caida(d => d === 10 ? null : d === 11 ? '44.220' : '0.000');
  const none = caida(() => null);
  const s = (orden, nivel, area, grupo, disponibilidad, c = full) => ({ orden, nivel, area, grupo, total_nodos: 3, con_datos: 2, sin_datos: 1, disponibilidad, caida_por_dia: { ...c } });
  const n = (node_id, area, grupo, disponibilidad, c) => ({ node_id, nombre: `N${node_id}`, area, grupo, estado: disponibilidad ? 'con_datos' : 'sin_datos', registros: 1, disponibilidad, caida_por_dia: c });
  return {
    mes, dias_mes: days, mes_en_curso: !!today, estado_mes: today ? 'provisional' : 'cerrado', provisional: !!today, fuente: 'Orion.ResponseTime', version: 'x',
    solicitud: null, ultimo_fallo: null,
    calculo: { id: 1, fin: null, hash: 'x', integridad_verificada: true, registros: 1, advertencias: [],
      periodo: { local_desde: `${mes}-01 00:00:00`, local_hasta: `${mes}-01 00:00:00`, local_fin_mes: '', utc_desde: '', utc_hasta: '' }, conteos: { total: 4, con_datos: 3, sin_datos: 1 } },
    dias: Array.from({ length: days }, (_, i) => ({ dia: i + 1, estado: !today || i + 1 < today ? 'completo' : i + 1 === today ? 'en_curso' : 'futuro' })),
    resumen: [
      s(1, 'GENERAL', null, null, '99.000'),
      s(2, 'AREA', 'CERT', null, '88.888', gap), s(3, 'GRUPO', 'CERT', 'SITE', '97.000', gap), s(4, 'GRUPO', 'CERT', 'LAB', '100.000'),
      s(5, 'AREA', 'RED', null, '100.000'), s(6, 'GRUPO', 'RED', 'RED-NORTE', '100.000'),
    ],
    nodos: [n(1, 'CERT', 'SITE', '100.000', full), n(2, 'CERT', 'SITE', '98.000', gap), n(3, 'CERT', 'SITE', null, none), n(4, 'CERT', 'LAB', '100.000', full), n(5, 'RED', 'RED-NORTE', '100.000', full)],
  };
}
