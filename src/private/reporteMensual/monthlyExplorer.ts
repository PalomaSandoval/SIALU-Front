import type { Report } from './components/OrionMonthlyAvailability.tsx';

/** Pure reading of the monthly report for the demo page: nothing is averaged or recalculated here. */
export type Summary = Report['resumen'][number];
export type NodeRow = Report['nodos'][number];
export type DayState = Report['dias'][number]['estado'];
/** undefined = not chosen; null = the report's own «Sin área» / «Sin grupo». */
export type Context = { area?: string | null; group?: string | null; node?: number; table?: 'areas' | 'explore' };
/** Availability in thousandths of a percent (95.556% = 95556), so 0 and 100 are compared exactly; null = no data. */
export type DayPoint = { day: number; value: number | null; state: DayState };
export type Kind = 'zero' | 'full' | 'none' | 'mid';
export type Level = 'areas' | 'grupos' | 'nodos';

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "2026-11" → "noviembre". */
export const monthOnly = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];
/** "2026-11" → "noviembre 2026". */
export const monthName = (month: string) => `${monthOnly(month)} ${month.slice(0, 4)}`;
/** Title of the daily line chart at the areas level (reporte mensual and the dashboard). */
export const AREAS_CHART_TITLE = 'Disponibilidad diaria por área';
/** State of each day of the month, as the line chart expects it. */
export const dayStates = (report: Report): DayState[] =>
  Array.from({ length: report.dias_mes }, (_, i) => report.dias.find(d => d.dia === i + 1)?.estado ?? 'completo');

export const areaName = (area: string | null) => area ?? 'Sin área';
/** "2026-11-23 14:45:59" (Orion local time, as stored) → "23/11/2026 14:45". */
export const orionTime = (local: string) => `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} ${local.slice(11, 16)}`;
export const groupName = (group: string | null) => group ?? 'Sin grupo';

/** The API's "44.220" → 44220. */
export const thousandths = (value: string | null): number | null => value === null ? null : Math.round(Number(value) * 1000);
export const formatPercent = (value: number | null) => value === null ? 'Sin datos'
  : `${Math.trunc(value / 1000)}.${String(value % 1000).padStart(3, '0')}%`;
export const kindOf = (value: number | null): Kind => value === null ? 'none' : value === 0 ? 'zero' : value === 100000 ? 'full' : 'mid';

/** `caida_por_dia` is the DROP of the day: availability = 100 − drop. null stays null («sin datos»), never 0%. */
export function dayPoints(report: Report, row: { caida_por_dia: Record<string, string | null> }): DayPoint[] {
  const states = new Map(report.dias.map(d => [d.dia, d.estado]));
  return Array.from({ length: report.dias_mes }, (_, i) => {
    const drop = thousandths(row.caida_por_dia[String(i + 1)] ?? null);
    return { day: i + 1, value: drop === null ? null : 100000 - drop, state: states.get(i + 1) ?? 'completo' };
  });
}

export function dayText(point: DayPoint): string {
  if (point.value === null) return point.state === 'futuro' ? 'Aún no transcurre' : 'Sin datos';
  return formatPercent(point.value) + (point.state === 'en_curso' ? ' (parcial, día en curso)' : '');
}

/** Context from the URL. An empty parameter is the null label («Sin área»): the API never sends blank labels. */
export function readContext(params: URLSearchParams): Context {
  const label = (key: string) => params.has(key) ? params.get(key) || null : undefined;
  const area = label('area');
  const group = area === undefined ? undefined : label('grupo');
  const rawNode = group === undefined ? null : params.get('nodo');
  const node = rawNode && /^\d+$/.test(rawNode) && Number.isSafeInteger(Number(rawNode)) && Number(rawNode) > 0 ? Number(rawNode) : undefined;
  const table = params.get('vista');
  return area === undefined && (table === 'areas' || table === 'explore') ? { area, group, node, table } : { area, group, node };
}
export function writeContext(month: string, context: Context): URLSearchParams {
  const params = new URLSearchParams({ mes: month });
  if (context.area === undefined) {
    if (context.table === 'areas' || context.table === 'explore') params.set('vista', context.table);
    return params;
  }
  params.set('area', context.area ?? '');
  if (context.group !== undefined) {
    params.set('grupo', context.group ?? '');
    if (context.node !== undefined) params.set('nodo', String(context.node));
  }
  return params;
}

const nodeCount = (s: Summary) => `${s.con_datos} de ${s.total_nodos} ${s.total_nodos === 1 ? 'nodo' : 'nodos'} con datos`;

/** One line of the chart. `monthly` is the API's own `disponibilidad`, never an average of the days. */
export type Series = { key: string; name: string; monthly: number | null; points: DayPoint[] };
/** One row of the table; `series` is the index of its line in the chart, when it has one. */
export type TableRow = {
  key: string; kind: 'area' | 'group' | 'node'; name: string; detail: string; monthly: number | null; points: DayPoint[];
  series?: number; drill?: Context; nodeId?: number;
};

export type View = {
  context: Context;
  level: Level;
  /** The URL asked for an area or group that this month does not have. */
  missing: boolean;
  areas: Summary[];
  /** Groups the «Grupo» filter offers: those of the chosen area, or every group while no area is chosen. */
  groups: Summary[];
  /** Nodes the «Nodo» filter offers (including nodes without records): of the chosen group, else of the chosen area, else all. */
  nodes: NodeRow[];
  series: Series[];
  rows: TableRow[];
  title: string;
};

/** Everything the page shows comes from this single stored report. */
export function buildView(report: Report, asked: Context): View {
  const areas = report.resumen.filter(s => s.nivel === 'AREA');
  const areaRow = asked.area === undefined ? undefined : areas.find(s => s.area === asked.area);
  const groups = report.resumen.filter(s => s.nivel === 'GRUPO' && (!areaRow || s.area === areaRow.area));
  const groupRow = !areaRow || asked.group === undefined ? undefined : groups.find(s => s.grupo === asked.group);
  const availableNodes = groupRow ? report.nodos.filter(n => n.area === groupRow.area && n.grupo === groupRow.grupo) : [];
  const offeredNodes = groupRow ? availableNodes : areaRow ? report.nodos.filter(n => n.area === areaRow.area) : report.nodos;
  const selectedNode = asked.node === undefined ? undefined : availableNodes.find(n => n.node_id === asked.node);
  const context: Context = areaRow ? { area: areaRow.area, group: groupRow?.grupo, node: selectedNode?.node_id }
    : { area: undefined, group: undefined, node: undefined,
      ...(asked.table === 'areas' || asked.table === 'explore' ? { table: asked.table } : {}) };
  const missing = (asked.area !== undefined && !areaRow) || (asked.group !== undefined && !groupRow) || (asked.node !== undefined && !selectedNode);
  const summaryRow = (s: Summary, series?: number): TableRow => ({
    key: `s${s.orden}`, kind: s.nivel === 'AREA' ? 'area' : 'group', name: s.nivel === 'AREA' ? areaName(s.area) : groupName(s.grupo),
    detail: `${s.nivel === 'AREA' ? 'Área' : 'Grupo'} · ${nodeCount(s)}`, monthly: thousandths(s.disponibilidad), points: dayPoints(report, s),
    series, drill: s.nivel === 'AREA' ? { area: s.area } : { area: s.area, group: s.grupo },
  });
  const nodeRow = (n: NodeRow, series?: number): TableRow => ({
    key: `n${n.node_id}`, kind: 'node', name: n.nombre ?? 'Nodo sin nombre', detail: `Nodo #${n.node_id}`,
    monthly: thousandths(n.disponibilidad), points: dayPoints(report, n), series, nodeId: n.node_id,
  });

  if (!areaRow) {
    const areaRows = areas.map((s, i) => summaryRow(s, i));
    const rows = asked.table === 'areas' ? areaRows : areaRows.flatMap((row, i) => [row, ...groups.filter(g => g.area === areas[i].area).flatMap(g => [
      summaryRow(g), ...report.nodos.filter(n => n.area === g.area && n.grupo === g.grupo).map(n => nodeRow(n)),
    ])]);
    return { context, level: 'areas', missing, areas, groups, nodes: offeredNodes, rows, series: areaRows.map(toSeries), title: 'Todas las áreas' };
  }
  if (!groupRow) {
    const rows = groups.map((s, i) => summaryRow(s, i));
    return { context, level: 'grupos', missing, areas, groups, nodes: offeredNodes, rows, series: rows.map(toSeries), title: areaName(areaRow.area) };
  }
  const nodes: TableRow[] = (selectedNode ? [selectedNode] : availableNodes).map((n, i) => nodeRow(n, i));
  return {
    context, level: 'nodos', missing, areas, groups, nodes: availableNodes, series: nodes.map(toSeries),
    rows: [summaryRow(areaRow), summaryRow(groupRow), ...nodes],
    title: `${areaName(areaRow.area)} › ${groupName(groupRow.grupo)}${selectedNode ? ` › ${selectedNode.nombre ?? `Nodo #${selectedNode.node_id}`}` : ''}`,
  };
}

const toSeries = (row: TableRow): Series => ({ key: row.key, name: row.name, monthly: row.monthly, points: row.points });

/** Rows for the chart: one per day; `s{index}` is the availability in % of each series, null = no data (a gap). */
export type ChartRow = { day: number } & Record<string, number | null>;
export const seriesKey = (index: number) => `s${index}`;
export function chartRows(series: Series[], days: number): ChartRow[] {
  return Array.from({ length: days }, (_, i) => {
    const row: ChartRow = { day: i + 1 };
    series.forEach((s, j) => { const v = s.points[i]?.value ?? null; row[seriesKey(j)] = v === null ? null : v / 1000; });
    return row;
  });
}

/** Vertical scale of the chart, in %. */
export type Scale = { lower: number; ticks: number[]; decimals: number; zoomed: boolean };
export const FULL_SCALE: Scale = { lower: 0, ticks: [0, 25, 50, 75, 100], decimals: 0, zoomed: false };
/** Every step divides 100, so the top tick is always exactly 100 %. */
const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25];
const round = (n: number) => Math.round(n * 1000) / 1000;

function scaleAt(target: number): Scale {
  const step = STEPS.find(s => (100 - target) / s <= 6) ?? 25;
  // Keep the plot boundary close to the data without crowding the axis labels.
  const boundaryStep = [...STEPS].reverse().find(s => s <= step / 5) ?? step;
  const lower = round(Math.floor(round(target / boundaryStep)) * boundaryStep);
  const ticks = [lower];
  for (let k = Math.floor(round(lower / step)) + 1; round(k * step) <= 100; k++) ticks.push(round(k * step));
  const decimals = Math.max(String(step).split('.')[1]?.length ?? 0, String(lower).split('.')[1]?.length ?? 0);
  return { lower, ticks, decimals, zoomed: true };
}

/** Tightest shared scale for percentages already stored by the report. */
export function scaleForPercentages(values: number[]): Scale | null {
  if (values.length === 0) return null;
  const lowest = Math.min(...values);
  const span = Math.max(100 - lowest, 1);
  const raw = lowest - Math.max(span * 0.1, 0.1);
  const scale = scaleAt(raw);
  return scale.lower <= 0 ? null : scale;
}

/**
 * Zoomed scale: from a round value a little under the lowest daily value on screen up to 100 %.
 * null when there is nothing to zoom (no data, or the lowest value is already near 0 %).
 */
export function zoomedScale(series: Series[]): Scale | null {
  let min = Infinity;
  for (const s of series) for (const p of s.points) if (p.value !== null && p.value < min) min = p.value;
  return min === Infinity ? null : scaleForPercentages([min / 1000]);
}

/** Safe zoom steps from the full axis to the tightest range that still includes every measured day. */
export function zoomScales(series: Series[]): Scale[] {
  const tightest = zoomedScale(series);
  if (!tightest) return [FULL_SCALE];
  const span = 100 - tightest.lower;
  const levels = [FULL_SCALE];
  for (const multiplier of [8, 4, 2]) {
    const target = 100 - span * multiplier;
    if (target <= 0) continue;
    const scale = scaleAt(target);
    if (scale.lower <= 0 || levels.some(level => level.lower === scale.lower)) continue;
    levels.push(scale);
  }
  if (!levels.some(level => level.lower === tightest.lower)) levels.push(tightest);
  return levels.sort((a, b) => a.lower - b.lower);
}
