import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown, CircleSlash, Clock, X } from 'lucide-react';
import type { Report } from './OrionMonthlyAvailability.tsx';
import { MonthlyAvailabilityChart, Swatch } from './MonthlyAvailabilityChart.tsx';
import { MonthlyGroupBars } from './MonthlyGroupBars.tsx';
import { MonthlyFilterPicker } from './MonthlyFilterPicker.tsx';
import type { FilterOption } from './MonthlyFilterPicker.tsx';
import { MonthlyNodeSearch } from './MonthlyNodeSearch.tsx';
import { AREAS_CHART_TITLE, areaName, buildView, dayStates, dayText, formatPercent, groupName, kindOf, monthName, monthOnly } from '../monthlyExplorer.ts';
import type { Context, DayPoint, View } from '../monthlyExplorer.ts';

type Go = (context: Context) => void;

function Percent({ value }: { value: number | null }) {
  const kind = kindOf(value);
  const Icon = kind === 'full' ? Check : kind === 'zero' ? X : kind === 'none' ? CircleSlash : null;
  return <span className={`omx-value is-${kind}`}>{Icon && <Icon size="0.9em" strokeWidth={3} aria-hidden="true" />}{formatPercent(value)}</span>;
}

function DayCell({ point }: { point: DayPoint }) {
  if (point.value === null && point.state === 'futuro') return <td className="omx-day is-future" title="Aún no transcurre"><span aria-hidden="true">—</span><span className="omx-sr">Aún no transcurre</span></td>;
  const kind = kindOf(point.value);
  return <td className={`omx-day is-${kind}`} title={dayText(point)}>
    {kind === 'none' ? <><span aria-hidden="true">s/d</span><span className="omx-sr">Sin datos</span></>
      : kind === 'zero' ? '0' : kind === 'full' ? <span className="omx-sr">100% de disponibilidad</span> : formatPercent(point.value).slice(0, -1)}
    {point.value !== null && point.state === 'en_curso' && <><span aria-hidden="true">*</span><span className="omx-sr"> parcial</span></>}
  </td>;
}

const LEVEL_TEXT = { areas: 'Reporte completo', grupos: 'Grupos del área', nodos: 'Área, grupo y nodos' } as const;

function DetailTable({ report, view, go }: { report: Report; view: View; go: Go }) {
  const days = Array.from({ length: report.dias_mes }, (_, i) => i + 1);
  const states = new Map(report.dias.map(d => [d.dia, d.estado]));
  return <section className="omx-card" aria-labelledby="omx-table">
    <div className="omx-card-head"><div>
      <h2 id="omx-table">Detalle: {view.context.table === 'areas' ? 'áreas' : view.context.node === undefined ? LEVEL_TEXT[view.level].toLowerCase() : 'área, grupo y nodo'}</h2>
      <p>{view.title} · {monthName(report.mes)}</p>
    </div></div>
    <p className="omx-table-guide">Una celda en blanco equivale a 100% de disponibilidad; s/d significa sin datos.</p>
    <ul className="omx-legend omx-cell-legend" aria-label="Significado de las celdas">
      <li><b className="omx-chip is-full">100</b> Disponibilidad total</li>
      <li><b className="omx-chip is-zero">0</b> Sin disponibilidad</li>
      <li><b className="omx-chip is-none">s/d</b> Sin datos (no equivale a 0%)</li>
      {report.dias.some(d => d.estado === 'en_curso') && <li><b className="omx-chip">*</b> Día en curso, valor parcial</li>}
      {report.dias.some(d => d.estado === 'futuro') && <li><b className="omx-chip">—</b> Aún no transcurre</li>}
    </ul>
    {view.rows.length === 0 ? <p className="omx-findings-empty">No hay filas para mostrar en este nivel.</p>
      : <div className="omx-table-wrap" role="region" aria-labelledby="omx-table" tabIndex={0}><table className="omx-table">
      <thead><tr><th scope="col" className="omx-name">{view.level === 'grupos' ? 'Grupo' : view.context.table === 'areas' ? 'Área' : 'Área / grupo / nodo'}</th>
        <th scope="col" className="omx-month">Mensual</th>
        {days.map(d => <th key={d} scope="col" className={`omx-day${states.get(d) === 'futuro' ? ' is-future-head' : ''}`}
          title={states.get(d) === 'en_curso' ? 'Día en curso' : states.get(d) === 'futuro' ? 'Aún no transcurre' : undefined}><span className="omx-sr">Día </span>{d}</th>)}</tr></thead>
      <tbody>
        {view.rows.map(row => <tr key={row.key} className={`is-${row.kind}`} data-node={row.nodeId}>
          <th scope="row" className="omx-name">
            <span className="omx-name-line">{row.series !== undefined && <Swatch index={row.series} muted={!row.points.some(point => point.value !== null && point.value < 100000)} name={row.name} />}
              {row.drill ? <button type="button" onClick={() => go(row.drill!)}>{row.name}<span className="omx-sr">{row.kind === 'area' ? ', ver sus grupos' : ', ver sus nodos'}</span></button> : <strong>{row.name}</strong>}</span>
            <small>{row.detail}</small>
          </th>
          <td className="omx-month"><Percent value={row.monthly} /></td>
          {row.points.map(p => <DayCell key={p.day} point={p} />)}
        </tr>)}
      </tbody>
    </table></div>}
  </section>;
}

/** The table view is separate from the area, group and node drill-down. */
export function MonthlyFilters({ report, view, navigate }: { report: Report; view: View; navigate: Go }) {
  const { context } = view;
  const mode = context.area !== undefined || context.table === 'explore' ? 'explore' : context.table === 'areas' ? 'areas' : 'complete';
  const areas: FilterOption[] = report.resumen.filter(row => row.nivel === 'AREA').map(row => ({
    key: String(row.orden), label: areaName(row.area), selected: context.area === row.area,
    select: () => navigate({ area: row.area }),
  }));
  const groups: FilterOption[] = [
    { key: 'all', label: 'Todos los grupos', selected: context.group === undefined, select: () => navigate({ area: context.area }) },
    ...report.resumen.filter(row => row.nivel === 'GRUPO' && context.area !== undefined && row.area === context.area).map(row => ({
    key: String(row.orden), label: groupName(row.grupo),
    selected: context.group === row.grupo,
    select: () => navigate({ area: row.area, group: row.grupo }),
  }))];
  const nodes: FilterOption[] = [
    { key: 'all', label: 'Todos los nodos', selected: context.node === undefined, select: () => navigate({ area: context.area, group: context.group }) },
    ...report.nodos.filter(row => context.area !== undefined && context.group !== undefined && row.area === context.area && row.grupo === context.group).map(row => ({
    key: String(row.node_id), label: row.nombre ?? `Nodo #${row.node_id}`,
    detail: `#${row.node_id}`,
    selected: context.node === row.node_id, select: () => navigate({ area: row.area, group: row.grupo, node: row.node_id }),
  }))];
  const selectedArea = areas.find(option => option.selected);
  const selectedGroup = groups.find(option => option.selected);
  const selectedNode = nodes.find(option => option.selected);
  const quickNodes: FilterOption[] = report.nodos.map(row => ({
    key: String(row.node_id), label: row.nombre ?? `Nodo #${row.node_id}`,
    detail: `${areaName(row.area)} / ${groupName(row.grupo)} · #${row.node_id}`,
    selected: context.node === row.node_id,
    select: () => navigate({ area: row.area, group: row.grupo, node: row.node_id }),
  }));
  return <section className="omx-card omx-filter-card" aria-labelledby="omx-filter-title">
    <div className="omx-filter-top">
      <h2 id="omx-filter-title">Vista del reporte</h2>
      <div className="omx-view-modes" role="group" aria-label="Contenido de la tabla">
        <button type="button" aria-pressed={mode === 'complete'} onClick={() => navigate({})}>Reporte completo</button>
        <button type="button" aria-pressed={mode === 'areas'} onClick={() => navigate({ table: 'areas' })}>Solo áreas</button>
        <button type="button" aria-pressed={mode === 'explore'} onClick={() => navigate({ table: 'explore' })}>Explorar</button>
      </div>
    </div>
    <div className="omx-quick-search">
      <MonthlyNodeSearch options={quickNodes} selectedLabel={context.node === undefined ? undefined : selectedNode?.label ?? `Nodo #${context.node}`} onClear={() => navigate({})} />
      <button type="button" className="omx-clear-filters" disabled={mode === 'complete'}
        onClick={() => navigate({})}>
        <X size={16} aria-hidden="true" />Borrar filtro
      </button>
    </div>
    {mode === 'explore' && <div className="omx-filter-row" role="group" aria-label="Filtros de área, grupo y nodo">
      <MonthlyFilterPicker label="Área" value={selectedArea?.label ?? 'Seleccionar área'} options={areas} />
      <MonthlyFilterPicker label="Grupo" value={context.area === undefined ? 'Elige un área primero' : selectedGroup?.label ?? 'Todos los grupos'} options={groups} disabled={context.area === undefined} />
      <MonthlyFilterPicker label="Nodo" value={context.group === undefined ? 'Elige un grupo primero' : selectedNode?.label ?? 'Todos los nodos'} options={nodes} disabled={context.group === undefined} />
    </div>}
  </section>;
}

/** Chart and detail of one stored report; `asked` is the context of the URL. */
export function MonthlyExplorer({ report, asked, navigate }: { report: Report; asked: Context; navigate: Go }) {
  const [linesExpanded, setLinesExpanded] = useState(true);
  const [barsExpanded, setBarsExpanded] = useState(true);
  const view = useMemo(() => buildView(report, asked), [report, asked.area, asked.group, asked.node, asked.table]);
  const awaitingArea = view.context.table === 'explore' && view.context.area === undefined;
  const states = useMemo(() => dayStates(report), [report]);
  const month = monthName(report.mes);
  const chartTitle = view.level === 'areas' ? AREAS_CHART_TITLE
    : view.level === 'grupos' ? `Disponibilidad diaria de los grupos de ${view.title}`
      : view.context.node === undefined ? `Disponibilidad diaria de los nodos de ${view.title}` : `Disponibilidad diaria de ${view.title}`;
  const empty = view.level === 'areas' ? 'No hay áreas en este reporte.' : view.level === 'grupos' ? 'Esta área no tiene grupos en este reporte.' : 'Este grupo no tiene nodos en este reporte.';

  const heading: ReactNode = <><h2 id="omx-chart-title">{chartTitle}</h2>
    <p><span className="omx-month-name">{month}</span>
      {report.provisional && <span className="omx-badge"><Clock size={13} aria-hidden="true" />Provisional</span>}</p></>;

  return <>
    {view.missing && <p className="omx-note" role="status">El área, grupo o nodo solicitado no existe en {month}; se muestra «{view.title}».</p>}

    <MonthlyFilters report={report} view={view} navigate={navigate} />
    {awaitingArea && <p className="omx-card omx-explore-prompt" role="status">Selecciona un área para explorar sus grupos y nodos, o busca un nodo por nombre o número de nodo.</p>}
    {!awaitingArea && (view.level !== 'nodos' || view.context.node !== undefined) && <section className="omx-card omx-chart-card" aria-labelledby="omx-lines-toggle">
      <button id="omx-lines-toggle" className="omx-collapse-toggle" type="button" aria-expanded={linesExpanded} aria-controls="omx-lines-content"
        onClick={() => setLinesExpanded(expanded => !expanded)}>
        <span>Gráfica de líneas</span><span>{linesExpanded ? 'Contraer' : 'Mostrar'}</span><ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id="omx-lines-content" hidden={!linesExpanded}>
        {linesExpanded && (view.series.length ? <MonthlyAvailabilityChart series={view.series} states={states} monthLabel={monthOnly(report.mes)} label={`${chartTitle}, ${month}`} heading={heading} />
          : <><div className="omx-card-head"><div>{heading}</div></div><p className="omx-findings-empty">{empty}</p></>)}
      </div>
    </section>}

    {!awaitingArea && view.context.node === undefined && <section className="omx-card omx-bars-card" aria-label="Disponibilidad mensual en barras">
      <button className="omx-collapse-toggle" type="button" aria-expanded={barsExpanded} aria-controls="omx-bars-content"
        onClick={() => setBarsExpanded(expanded => !expanded)}>
        <span>Gráficas individuales de barras</span><span>{barsExpanded ? 'Contraer' : 'Mostrar'}</span><ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id="omx-bars-content" hidden={!barsExpanded}>
        {barsExpanded && <MonthlyGroupBars report={report} view={view} />}
      </div>
    </section>}

    {!awaitingArea && <DetailTable report={report} view={view} go={navigate} />}
    <p className="omx-sr" aria-live="polite">{awaitingArea ? 'Selecciona un área para explorar' : `Mostrando ${view.title}, ${month}`}</p>
  </>;
}
