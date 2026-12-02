import type { Report } from './OrionMonthlyAvailability.tsx';
import { areaName, groupName } from './monthlyExplorer.ts';
import type { NodeRow, Summary } from './monthlyExplorer.ts';

/**
 * Choice of what to export in the monthly PDF. Only selects rows of the stored calculation; the API validates the
 * scope again and renders the PDF (GET /meses/{mes}/pdf?calculo=…&alcance=…).
 */
export type ScopeType = 'general' | 'area' | 'grupo' | 'nodo';
/**
 * `area` / `group`: the label as JSON, as the API expects it (["CCTV"]; [null] = «Sin área» / «Sin grupo»); '' = not chosen.
 * `charts`: add the charts before the table (on by default).
 */
export type Selection = { type: ScopeType; area: string; group: string; node: string; charts?: boolean };

export const SCOPE_TYPES: { type: ScopeType; label: string; detail: string }[] = [
  { type: 'general', label: 'Reporte general completo', detail: 'Todas las áreas, grupos y nodos del mes.' },
  { type: 'area', label: 'Un área completa', detail: 'Resumen del área, todos sus grupos y sus nodos.' },
  { type: 'grupo', label: 'Un grupo', detail: 'Resúmenes del área y del grupo, y todos los nodos del grupo.' },
  { type: 'nodo', label: 'Un nodo', detail: 'Resúmenes del área y del grupo como contexto, y el nodo elegido.' },
];

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const monthTitle = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const labelKey = (label: string | null) => JSON.stringify([label]);
export const nodeName = (node: NodeRow) => `${node.nombre ?? 'Nodo sin nombre'} (#${node.node_id})`;

export type ExportOptions = {
  areas: Summary[]; groups: Summary[]; nodes: NodeRow[];
  area?: Summary; group?: Summary; node?: NodeRow;
};

/** Areas, the groups of the chosen area and the nodes of the chosen group; a choice that does not exist is dropped. */
export function exportOptions(report: Report, selection: Selection): ExportOptions {
  const areas = report.resumen.filter(s => s.nivel === 'AREA');
  const area = areas.find(s => labelKey(s.area) === selection.area);
  const groups = area ? report.resumen.filter(s => s.nivel === 'GRUPO' && s.area === area.area) : [];
  const group = groups.find(s => labelKey(s.grupo) === selection.group);
  const nodes = group ? report.nodos.filter(n => n.area === group.area && n.grupo === group.grupo) : [];
  const node = nodes.find(n => String(n.node_id) === selection.node);
  return { areas, groups, nodes, area, group, node };
}

/** Every new dialog starts with the complete report and charts included. */
export function initialSelection(): Selection {
  return { type: 'general', area: '', group: '', node: '', charts: true };
}

/** Same cascade as the page filters: a new area clears group and node; a new group clears the node. */
export function changeSelection(selection: Selection, change: Partial<Selection>): Selection {
  if (change.area !== undefined && change.area !== selection.area) return { ...selection, ...change, group: '', node: '' };
  if (change.group !== undefined && change.group !== selection.group) return { ...selection, ...change, node: '' };
  return { ...selection, ...change };
}

/** What still has to be chosen, or null when the selection can be exported. */
export function missingChoice(report: Report, selection: Selection): string | null {
  if (selection.type === 'general') return null;
  const { area, group, node } = exportOptions(report, selection);
  if (!area) return 'Elige un área.';
  if (selection.type === 'area') return null;
  if (!group) return 'Elige un grupo.';
  if (selection.type === 'grupo') return null;
  return node ? null : 'Elige un nodo.';
}

/** e.g. «Noviembre 2026 · Área CCTV · Todos los grupos y nodos». */
export function selectionSummary(report: Report, selection: Selection): string {
  return [scopeSummary(report, selection), selection.charts ? 'Con gráficas' : ''].filter(Boolean).join(' · ');
}

function scopeSummary(report: Report, selection: Selection): string {
  const { area, group, node } = exportOptions(report, selection);
  const parts = [`${monthTitle(report.mes)}${report.provisional ? ' (provisional)' : ''}`];
  if (selection.type === 'general') return [...parts, 'Reporte general', 'Todas las áreas, grupos y nodos'].join(' · ');
  parts.push(area ? `Área ${areaName(area.area)}` : 'Área sin elegir');
  if (selection.type === 'area') parts.push('Todos los grupos y nodos');
  else {
    parts.push(group ? `Grupo ${groupName(group.grupo)}` : 'Grupo sin elegir');
    parts.push(selection.type === 'grupo' ? 'Todos los nodos' : node ? `Nodo ${nodeName(node)}` : 'Nodo sin elegir');
  }
  return parts.join(' · ');
}

/** Query of the PDF endpoint: always tied to the calculation shown; only the parameters the scope needs. */
export function pdfQuery(report: Report, selection: Selection): URLSearchParams {
  if (!report.calculo) throw new Error('El mes no tiene un cálculo exportable.');
  const params = new URLSearchParams({ calculo: String(report.calculo.id) });
  if (selection.charts) params.set('graficas', '1');
  if (selection.type === 'general') return params;
  const { area, group, node } = exportOptions(report, selection);
  if (missingChoice(report, selection) || !area) throw new Error('Falta completar la selección.');
  params.set('alcance', selection.type);
  params.set('area', labelKey(area.area));
  if (selection.type !== 'area' && group) params.set('grupo', labelKey(group.grupo));
  if (selection.type === 'nodo' && node) params.set('nodo', String(node.node_id));
  return params;
}

/** The file name the API sends (Content-Disposition); otherwise one built here with month and scope. */
export function pdfFilename(report: Report, selection: Selection, disposition: string | null): string {
  const sent = disposition?.match(/filename="([A-Za-z0-9._-]+\.pdf)"/)?.[1];
  if (sent) return sent;
  const scope = selection.type === 'general' ? '' : selection.type === 'nodo' ? `-nodo-${selection.node}` : `-${selection.type}`;
  return `disponibilidad-orion-${report.mes}${report.provisional ? '-provisional' : ''}${scope}${selection.charts ? '-graficas' : ''}.pdf`;
}
