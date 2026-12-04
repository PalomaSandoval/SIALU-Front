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
  const { MonthlyExplorer } = await server.ssrLoadModule('/src/private/reporteMensual/components/MonthlyExplorer.tsx');
  const { buildView, chartRows, zoomedScale, zoomScales, FULL_SCALE, readContext, writeContext } = await server.ssrLoadModule('/src/private/reporteMensual/monthlyExplorer.ts');
  const render = (report, asked) => renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(MonthlyExplorer, { report, asked, navigate: () => undefined })));
  const rowKinds = html => [...html.matchAll(/<tr class="is-(area|group|node)"/g)].map(m => m[1]);
  const ranking = html => (html.split('class="omx-ranking"')[1] ?? '').split('</ol>')[0].match(/<li[ >]/g)?.length ?? 0;
  const bars = html => [...(html.split('omx-bars-card')[1] ?? '').split('id="omx-table"')[0].matchAll(/class="omd-group-plot" role="img" aria-label="([^"]*)"/g)].map(m => m[1]);
  const dayColumns = html => [...html.matchAll(/<span class="omx-sr">Día <\/span>(\d+)<\/th>/g)].map(m => Number(m[1]));

  // 1) Full report: one line per area; table includes every area, group and node.
  const r = example('2026-10', 31);
  let html = render(r, {});
  assert.equal(buildView(r, {}).series.length, 2); assert.equal(ranking(html), 2, 'level 1: one ranking entry per area');
  assert.deepEqual(rowKinds(html), ['area', 'group', 'node', 'node', 'node', 'group', 'node', 'area', 'group', 'node'], 'full report table: area → group → nodes');
  assert.match(html, /Detalle: reporte completo/);
  const fullNode = buildView(r, {}).rows.find(row => row.nodeId === 2);
  assert.equal(fullNode?.monthly, 98000); assert.equal(fullNode?.points[10].value, 55780, 'complete table uses stored node values');
  assert.match(html, /aria-pressed="true">Reporte completo<\/button>/, 'initial complete report');
  assert.doesNotMatch(html, /aria-label="Área:/, 'cascading filters appear only in Explore');
  assert.match(html, /<label[^>]*>Buscar por nodo<\/label>/);
  assert.match(html, /<input[^>]*placeholder="Buscar por nombre o número de nodo"/);
  assert.match(html, /class="omx-clear-filters" disabled=""[^>]*>.*Borrar filtro<\/button>/);
  assert.equal(buildView(r, {}).groups.length, 3, 'groups of every area');
  assert.equal(buildView(r, {}).nodes.length, 5, 'nodes of every group');
  assert.match(html, /88\.888%/, 'monthly value from the API, not an average');
  assert.doesNotMatch(html, /reporte-mensual-general|Ver reporte general completo/, 'no duplicate navigation');
  // Bars of the former general report, below the full line chart: one panel per area with its groups.
  assert.match(html, /omx-chart-card[\s\S]*omx-bars-card[\s\S]*id="omx-table"/, 'order: lines, bars, table');
  assert.match(html, /Disponibilidad mensual de los grupos, por área/);
  assert.deepEqual(bars(html), ['SITE: 97.000%', 'LAB: 100.000%', 'RED-NORTE: 100.000%']);
  console.log('OK   nivel 1: una línea por área + barras de grupos por área, tabla completa de áreas, grupos y nodos');

  // «Solo áreas» is a table view, distinct from the full report.
  const areaOnlyView = buildView(r, { table: 'areas' });
  const areaOnlyHtml = render(r, { table: 'areas' });
  assert.deepEqual(areaOnlyView.rows.map(row => row.kind), ['area', 'area']);
  assert.equal(areaOnlyView.series.length, 2, 'the chart still has one line per area');
  assert.match(areaOnlyHtml, /Detalle: áreas/);
  assert.match(areaOnlyHtml, /aria-pressed="true">Solo áreas<\/button>/);
  assert.match(areaOnlyHtml, /class="omx-clear-filters"[^>]*>.*Borrar filtro<\/button>/);
  assert.equal(writeContext(r.mes, { table: 'areas' }).get('vista'), 'areas');
  assert.equal(readContext(writeContext(r.mes, { table: 'areas' })).table, 'areas');
  assert.deepEqual(bars(areaOnlyHtml), bars(html));
  console.log('OK   «Solo áreas»: solo áreas en la tabla; «Reporte completo»: áreas, grupos y nodos');

  const exploreHtml = render(r, { table: 'explore' });
  assert.match(exploreHtml, /aria-pressed="true">Explorar<\/button>/);
  assert.match(exploreHtml, /aria-label="Área: Seleccionar área"/);
  assert.match(exploreHtml, /Selecciona un área para explorar sus grupos y nodos/);
  assert.doesNotMatch(exploreHtml, /omx-chart-card|omx-bars-card|id="omx-table"/);
  assert.equal(readContext(writeContext(r.mes, { table: 'explore' })).table, 'explore');

  // 2) An area: «Todos los grupos», one line per group; table = blue group rows only.
  html = render(r, { area: 'CERT' });
  assert.equal(ranking(html), 2); assert.deepEqual(rowKinds(html), ['group', 'group']);
  assert.match(html, /aria-pressed="true">Explorar<\/button>/);
  assert.match(html, /class="omx-clear-filters"[^>]*>.*Borrar filtro<\/button>/, 'clear button is available for an area filter');
  assert.match(html, /aria-label="Área: CERT"/);
  assert.doesNotMatch(html, /RED-NORTE/);
  assert.deepEqual(bars(html), ['SITE: 97.000%', 'LAB: 100.000%'], 'bars: only the groups of the area');
  assert.match(html, /Disponibilidad mensual de los grupos de CERT/);
  assert.match(html, /aria-label="Grupo: Todos los grupos"/);
  assert.match(html, /aria-label="Nodo: Elige un grupo primero"/);
  assert.equal(buildView(r, { area: 'CERT' }).nodes.length, 4, 'nodes of the area only');
  console.log('OK   nivel 2: «Todos los grupos», una línea y una barra por grupo del área, tabla solo con filas de grupo');

  // 3) Area + group with all nodes: bars and table, without the crowded line chart.
  html = render(r, { area: 'CERT', group: 'SITE' });
  assert.equal(ranking(html), 0); assert.deepEqual(rowKinds(html), ['area', 'group', 'node', 'node', 'node']);
  assert.doesNotMatch(html, /omx-chart-card|Gráfica de líneas/);
  assert.match(html, /aria-label="Grupo: SITE"/);
  assert.match(html, /aria-label="Nodo: Todos los nodos"/);
  assert.deepEqual(bars(html), ['N1: 100.000%', 'N2: 98.000%', 'N3: Sin datos'], 'bars: nodes of the group');
  const switched = buildView(r, { area: 'RED', group: 'SITE' });
  assert.equal(switched.context.group, undefined); assert.equal(switched.level, 'grupos');
  console.log('OK   nivel 3: sin gráfica de líneas; barras y tabla área → grupo → nodos');

  // Selecting a node narrows the chart and detail; changing group clears a stale node.
  const selectedNode = buildView(r, { area: 'CERT', group: 'SITE', node: 2 });
  assert.equal(selectedNode.series.length, 1);
  assert.deepEqual(selectedNode.rows.map(row => row.kind), ['area', 'group', 'node']);
  assert.equal(selectedNode.nodes.length, 3, 'selector still offers all nodes of the group');
  assert.equal(selectedNode.context.node, 2);
  const nodeHtml = render(r, { area: 'CERT', group: 'SITE', node: 2 });
  assert.equal(ranking(nodeHtml), 1);
  assert.match(nodeHtml, /aria-label="Nodo: N2"/);
  assert.match(nodeHtml, /<input[^>]*value="N2"/);
  assert.match(nodeHtml, /class="omx-clear-filters"[^>]*>.*Borrar filtro<\/button>/);
  assert.deepEqual(bars(nodeHtml), [], 'a specific node has no one-value bar block');
  assert.match(nodeHtml, /omx-chart-card/, 'the specific node keeps its line chart');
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
  assert.match(html, /s\/d/);
  console.log('OK   datos de la gráfica: 100 − caída (44.220 → 55.78), día null = hueco, nodo sin datos sin línea');

  // Zoomed vertical scale: from a round value a little under the lowest visible day, up to 100 %.
  const scale = zoomedScale(v.series);
  assert.deepEqual([scale.lower, scale.ticks.at(-1), scale.zoomed], [50, 100, true]);
  assert.ok(scale.lower < 55.78 && 55.78 - scale.lower < 10, 'small margin under the lowest value');
  assert.match(nodeHtml, /Escala: <strong>50–100%<\/strong>/);
  assert.match(nodeHtml, /aria-label="Acercar gráfica"/); assert.match(nodeHtml, /aria-label="Alejar gráfica"/);
  assert.deepEqual(zoomScales(v.series).map(level => level.lower), [0, 50]);
  const high = zoomedScale([{ points: [{ value: 92311 }, { value: 100000 }, { value: null }] }]);
  assert.deepEqual([high.lower, high.ticks], [91.5, [91.5, 92, 94, 96, 98, 100]]);
  const novemberLike = zoomedScale([{ points: [{ value: 80700 }, { value: 100000 }] }]);
  assert.deepEqual([novemberLike.lower, novemberLike.ticks], [78, [78, 80, 85, 90, 95, 100]], 'minimum around 80% must not leave the axis at 75%');
  const safeSteps = zoomScales([{ points: [{ value: 92311 }, { value: 100000 }, { value: null }] }]);
  assert.deepEqual(safeSteps.map(level => level.lower), [0, 30, 66, 83, 91.5]);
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
  assert.match(nodeHtml, /Línea interrumpida: día sin datos/);
  assert.doesNotMatch(render(r, { area: 'CERT', group: 'LAB' }), /Línea interrumpida: día sin datos/);
  console.log('OK   escala: ampliada bajo el menor valor (55.78 → 50–100, 80.7 → 78–100, 92.311 → 91.5–100), completa si hay 0% o no hay datos');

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
  assert.match(html, /no existe en septiembre 2026/); assert.deepEqual(rowKinds(html), ['area', 'group', 'node']); assert.deepEqual(bars(html), ['RED-NORTE: 100.000%']);
  console.log('OK   cambio de mes: área inexistente → aviso y todas las áreas');

  // «Exportar PDF»: the view the user is on decides the scope (no request here; the API validates and renders).
  const pdf = await server.ssrLoadModule('/src/private/reporteMensual/pdf/monthlyPdfExport.ts');
  const general = await server.ssrLoadModule('/src/private/reporteMensual/components/OrionMonthlyAvailability.tsx');
  const twin = example('2026-11', 30);
  twin.resumen.push({ ...twin.resumen[5], orden: 7, nivel: 'AREA', area: null, grupo: null }, { ...twin.resumen[5], orden: 8, nivel: 'GRUPO', area: null, grupo: 'SITE' });
  twin.nodos.push({ ...twin.nodos[4], node_id: 9, nombre: null, area: null, grupo: 'SITE' });
  const query = (context, charts = false) => Object.fromEntries(pdf.pdfQuery(twin, pdf.viewSelection(buildView(twin, context).context), charts));
  assert.deepEqual(query({}), { calculo: '1', graficas: '0' }, 'complete report: table only by default');
  assert.deepEqual(query({ table: 'areas' }), { calculo: '1', graficas: '0', tabla: 'areas' }, 'only area rows');
  assert.deepEqual(query({ area: 'CERT' }), { calculo: '1', graficas: '0', tabla: 'grupos', alcance: 'area', area: '["CERT"]' }, 'groups of an area');
  assert.deepEqual(query({ area: 'CERT', group: 'SITE' }), { calculo: '1', graficas: '0', alcance: 'grupo', area: '["CERT"]', grupo: '["SITE"]' }, 'nodes of a group');
  assert.deepEqual(query({ area: 'CERT', group: 'SITE', node: 2 }), { calculo: '1', graficas: '0', alcance: 'nodo', area: '["CERT"]', grupo: '["SITE"]', nodo: '2' }, 'one node');
  assert.deepEqual(query({ area: null, group: 'SITE', node: 9 }), { calculo: '1', graficas: '0', alcance: 'nodo', area: '[null]', grupo: '["SITE"]', nodo: '9' }, 'Sin área stays distinct');
  assert.deepEqual(query({ area: 'CERT', group: 'SITE', node: 4 }), { calculo: '1', graficas: '0', alcance: 'grupo', area: '["CERT"]', grupo: '["SITE"]' }, 'node of another group: the group shown');
  assert.deepEqual(query({ area: 'NOPE' }), { calculo: '1', graficas: '0' }, 'missing area: the complete report shown');
  assert.deepEqual(query({ table: 'areas' }, true), { calculo: '1', graficas: '1', tabla: 'areas' }, 'checkbox adds charts without changing table scope');
  assert.throws(() => pdf.pdfQuery(twin, { type: 'grupo', area: '["CERT"]', group: '["NOPE"]', node: '' }));
  // Filters of the general report page → same scopes.
  assert.deepEqual(general.filterContext('', ''), {});
  assert.deepEqual(general.filterContext('["CERT"]', ''), { area: 'CERT' });
  assert.deepEqual(general.filterContext('', '["CERT","SITE"]'), { area: 'CERT', group: 'SITE' }, 'group chosen without area');
  assert.deepEqual(general.filterContext('[null]', '[null,"SITE"]'), { area: null, group: 'SITE' });
  assert.equal(pdf.pdfFilename(twin), 'Estadisticas de los enlaces y nodos noviembre del 2026.pdf');
  const explorerPage = readFileSync(new URL('../src/private/reporteMensual/main.tsx', import.meta.url), 'utf8');
  assert.ok(explorerPage.includes('pdf.exportPdf(shown, viewSelection(') && explorerPage.includes('MonthlyPdfExportMenu'),
    'the export menu downloads the active view');
  const routes = readFileSync(new URL('../src/routes/AppRoutes.tsx', import.meta.url), 'utf8');
  assert.match(routes, /path="\/servicios\/orion\/reporte-mensual-general" element={<MonthlyReportRedirect \/>}/, 'old general URL redirects');
  assert.doesNotMatch(routes, /OrionMonthlyAvailability/, 'no second monthly page');
  console.log('OK   exportar PDF: tabla de la vista activa; gráficas opcionales, filtros validados y nombre de archivo');

  const file = process.argv[2];
  if (file) {
    const real = JSON.parse(readFileSync(file, 'utf8')).data;
    const areas = real.resumen.filter(s => s.nivel === 'AREA');
    const h1 = render(real, {});
    assert.equal(ranking(h1), areas.length);
    assert.equal(rowKinds(h1).filter(k => k === 'area').length, areas.length);
    assert.equal(rowKinds(h1).filter(k => k === 'group').length, real.resumen.filter(s => s.nivel === 'GRUPO').length);
    assert.equal(rowKinds(h1).filter(k => k === 'node').length, real.nodos.length);
    const area = areas[0];
    const groups = real.resumen.filter(s => s.nivel === 'GRUPO' && s.area === area.area);
    const h2 = render(real, { area: area.area });
    assert.equal(ranking(h2), groups.length); assert.ok(rowKinds(h2).every(k => k === 'group'));
    if (groups[0]) {
      const nodes = real.nodos.filter(n => n.area === area.area && n.grupo === groups[0].grupo);
      const h3 = render(real, { area: area.area, group: groups[0].grupo });
      assert.equal(ranking(h3), 0); assert.deepEqual(rowKinds(h3), ['area', 'group', ...nodes.map(() => 'node')]);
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
