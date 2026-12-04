import type { Report } from '../components/OrionMonthlyAvailability.tsx';
import type { Context, NodeRow, Summary } from '../monthlyExplorer.ts';

/**
 * What the monthly PDF exports. Only selects rows of the stored calculation; the API validates the
 * scope again and renders the PDF (GET /meses/{mes}/pdf?calculo=…&alcance=…&graficas=0|1).
 */
export type ScopeType = 'general' | 'area' | 'grupo' | 'nodo';
/** `area` / `group`: the label as JSON, as the API expects it (["CCTV"]; [null] = «Sin área» / «Sin grupo»); '' = none. */
export type Selection = { type: ScopeType; area: string; group: string; node: string; table?: 'areas' | 'grupos' };

export const labelKey = (label: string | null) => JSON.stringify([label]);

/**
 * The PDF of the view the user is on: all areas → complete report; an area (its groups) → that area;
 * a group (its nodes) → that group; one node → that node.
 */
export function viewSelection(context: Context): Selection {
  if (context.area === undefined) return { type: 'general', area: '', group: '', node: '', ...(context.table === 'areas' ? { table: 'areas' as const } : {}) };
  const area = labelKey(context.area);
  if (context.group === undefined) return { type: 'area', area, group: '', node: '', table: 'grupos' };
  const group = labelKey(context.group);
  if (context.node === undefined) return { type: 'grupo', area, group, node: '' };
  return { type: 'nodo', area, group, node: String(context.node) };
}

type Chosen = { area?: Summary; group?: Summary; node?: NodeRow };

/** The rows of the report the selection names; a choice that does not exist in the report is left out. */
function chosen(report: Report, selection: Selection): Chosen {
  const area = report.resumen.find(s => s.nivel === 'AREA' && labelKey(s.area) === selection.area);
  const group = area && report.resumen.find(s => s.nivel === 'GRUPO' && s.area === area.area && labelKey(s.grupo) === selection.group);
  const node = group && report.nodos.find(n => n.area === group.area && n.grupo === group.grupo && String(n.node_id) === selection.node);
  return { area, group, node };
}

/** Query of the PDF endpoint: tied to the calculation shown and the visible table rows. */
export function pdfQuery(report: Report, selection: Selection, withCharts = false): URLSearchParams {
  if (!report.calculo) throw new Error('El mes no tiene un cálculo exportable.');
  const params = new URLSearchParams({ calculo: String(report.calculo.id), graficas: withCharts ? '1' : '0' });
  if (selection.table) params.set('tabla', selection.table);
  if (selection.type === 'general') return params;
  const { area, group, node } = chosen(report, selection);
  if (!area || (selection.type !== 'area' && !group) || (selection.type === 'nodo' && !node)) {
    throw new Error('La vista actual no existe en el reporte de este mes.');
  }
  params.set('alcance', selection.type);
  params.set('area', labelKey(area.area));
  if (group && selection.type !== 'area') params.set('grupo', labelKey(group.grupo));
  if (node && selection.type === 'nodo') params.set('nodo', String(node.node_id));
  return params;
}

/** Download name for the report's month, independent of the selected view. */
export function pdfFilename(report: Report): string {
  const [year, month] = report.mes.split('-');
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `Estadisticas de los enlaces y nodos ${months[Number(month) - 1]} del ${year}.pdf`;
}
