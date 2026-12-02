import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, CircleSlash, Clock, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, request } from '../../services/api.ts';
import { MonthPicker } from './OrionMonthlyAvailability.tsx';
import type { Report } from './OrionMonthlyAvailability.tsx';
import { MonthlyAvailabilityChart, Swatch } from './MonthlyAvailabilityChart.tsx';
import { MonthlyPdfExportDialog } from './MonthlyPdfExportDialog.tsx';
import { areaName, buildView, dayText, formatPercent, groupName, kindOf, readContext, writeContext } from './monthlyExplorer.ts';
import type { Context, DayPoint, View } from './monthlyExplorer.ts';
import '../catalogos/catalog-admin.css';
import './orion-monthly-availability.css';
import './orion-monthly-explorer.css';

type Months = { primer_mes: string; mes_actual: string; meses: { mes: string; estado_mes: Report['estado_mes'] }[] };
type Go = (context: Context) => void;

const BASE = '/monitoreo/disponibilidad/reporte-mensual';
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthOnly = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];
const monthName = (month: string) => `${monthOnly(month)} ${month.slice(0, 4)}`;
const summaryPercent = (value: string | null | undefined) => value == null ? 'Sin datos' : `${Number(value).toFixed(2)}%`;
const consultedAt = new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const periodSubtitle = (report: Report) => `1–${report.dias_mes} ${monthOnly(report.mes).slice(0, 3)} ${report.mes.slice(0, 4)}`;
/** "2026-11-23 14:45:59" (Orion local time, as stored) → "23/11/2026 14:45". */
const orionTime = (local: string) => `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} ${local.slice(11, 16)}`;

function errorText(reason: unknown, fallback: string): string {
  if (!(reason instanceof ApiError)) return reason instanceof Error ? reason.message : fallback;
  if (reason.status === 0) return 'No se pudo conectar con SIALU API.';
  if (reason.status === 401 || reason.status === 419) return 'Tu sesión de SIALU expiró. Vuelve a iniciar sesión.';
  return reason.message || fallback;
}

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

const LEVEL_TEXT = { areas: 'Áreas', grupos: 'Grupos del área', nodos: 'Área, grupo y nodos' } as const;

function DetailTable({ report, view, go }: { report: Report; view: View; go: Go }) {
  const days = Array.from({ length: report.dias_mes }, (_, i) => i + 1);
  const states = new Map(report.dias.map(d => [d.dia, d.estado]));
  return <section className="omx-card" aria-labelledby="omx-table">
    <div className="omx-card-head"><div>
      <h2 id="omx-table">Detalle: {view.context.node === undefined ? LEVEL_TEXT[view.level].toLowerCase() : 'área, grupo y nodo'}</h2>
      <p>{view.title} · {monthName(report.mes)}</p>
    </div><Link className="omx-full-report" to={`/servicios/orion/reporte-mensual-general?mes=${report.mes}`}>Ver reporte general completo</Link></div>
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
      <thead><tr><th scope="col" className="omx-name">{view.level === 'nodos' ? 'Área / grupo / nodo' : view.level === 'grupos' ? 'Grupo' : 'Área'}</th>
        <th scope="col" className="omx-month">Mensual</th>
        {days.map(d => <th key={d} scope="col" className={`omx-day${states.get(d) === 'futuro' ? ' is-future-head' : ''}`}
          title={states.get(d) === 'en_curso' ? 'Día en curso' : states.get(d) === 'futuro' ? 'Aún no transcurre' : undefined}><span className="omx-sr">Día </span>{d}</th>)}</tr></thead>
      <tbody>
        {view.rows.map(row => <tr key={row.key} className={`is-${row.kind}`} data-node={row.nodeId}>
          <th scope="row" className="omx-name">
            <span className="omx-name-line">{row.series !== undefined && <Swatch index={row.series} muted={!row.points.some(point => point.value !== null && point.value < 100000)} />}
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

export function MonthlyFilters({ view, navigate }: { view: View; navigate: Go }) {
  const { context } = view;
  const parse = (value: string): string | null | undefined => value ? JSON.parse(value)[0] : undefined;
  return <div className="omd-filters" role="group" aria-label="Filtros de área, grupo y nodo">
      <label>Área<select value={context.area === undefined ? '' : JSON.stringify([context.area])}
        onChange={e => navigate({ area: parse(e.target.value) })}>
        <option value="">Todas las áreas</option>
        {view.areas.map(s => <option key={s.orden} value={JSON.stringify([s.area])}>{areaName(s.area)}</option>)}
      </select></label>
      <label>Grupo<select disabled={context.area === undefined} value={context.group === undefined ? '' : JSON.stringify([context.group])}
        onChange={e => navigate({ area: context.area, group: parse(e.target.value) })}>
        <option value="">{context.area === undefined ? 'Elige primero un área' : 'Todos los grupos'}</option>
        {view.groups.map(s => <option key={s.orden} value={JSON.stringify([s.grupo])}>{groupName(s.grupo)}</option>)}
      </select></label>
      <label>Nodos<select disabled={context.group === undefined} value={context.node === undefined ? '' : String(context.node)}
        onChange={e => navigate({ area: context.area, group: context.group, node: e.target.value ? Number(e.target.value) : undefined })}>
        <option value="">{context.group === undefined ? 'Elige primero un grupo' : 'Todos los nodos'}</option>
        {view.nodes.map(n => <option key={n.node_id} value={n.node_id}>{n.nombre ?? 'Nodo sin nombre'} (#{n.node_id})</option>)}
      </select></label>
      <button className="omx-clear-filters" type="button" disabled={context.area === undefined && context.group === undefined && context.node === undefined}
        onClick={() => navigate({})}><X size={16} aria-hidden="true" />Borrar filtros</button>
    </div>;
}

/** Chart and detail of one stored report; `asked` is the context of the URL. */
export function MonthlyExplorer({ report, asked, navigate }: { report: Report; asked: Context; navigate: Go }) {
  const view = useMemo(() => buildView(report, asked), [report, asked.area, asked.group, asked.node]);
  const states = useMemo(() => Array.from({ length: report.dias_mes }, (_, i) => report.dias.find(d => d.dia === i + 1)?.estado ?? 'completo'), [report]);
  const month = monthName(report.mes);
  const chartTitle = view.level === 'areas' ? 'Disponibilidad diaria por área'
    : view.level === 'grupos' ? `Disponibilidad diaria de los grupos de ${view.title}`
      : view.context.node === undefined ? `Disponibilidad diaria de los nodos de ${view.title}` : `Disponibilidad diaria de ${view.title}`;
  const empty = view.level === 'areas' ? 'No hay áreas en este reporte.' : view.level === 'grupos' ? 'Esta área no tiene grupos en este reporte.' : 'Este grupo no tiene nodos en este reporte.';

  const heading: ReactNode = <><h2 id="omx-chart-title">{chartTitle}</h2>
    <p><span className="omx-month-name">{month}</span>
      {report.provisional && <span className="omx-badge"><Clock size={13} aria-hidden="true" />Provisional</span>}</p></>;

  return <>
    {view.missing && <p className="omx-note" role="status">El área, grupo o nodo solicitado no existe en {month}; se muestra «{view.title}».</p>}

    <section className="omx-card omx-chart-card" aria-labelledby="omx-chart-title">
      <MonthlyFilters view={view} navigate={navigate} />
      {view.series.length ? <MonthlyAvailabilityChart series={view.series} states={states} monthLabel={monthOnly(report.mes)} label={`${chartTitle}, ${month}`} heading={heading} />
        : <><div className="omx-card-head"><div>{heading}</div></div><p className="omx-findings-empty">{empty}</p></>}
    </section>

    <DetailTable report={report} view={view} go={navigate} />
    <p className="omx-sr" aria-live="polite">{`Mostrando ${view.title}, ${month}`}</p>
  </>;
}

/** Orion → Reporte mensual: line chart and detail table over the monthly report endpoint. */
export default function OrionMonthlyExplorer() {
  const [params, setParams] = useSearchParams();
  const [months, setMonths] = useState<Months | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [consultedOn, setConsultedOn] = useState<Date | null>(null);

  const loadMonths = useCallback((signal: AbortSignal) => request<{ data: Months }>(`${BASE}/meses`, { signal })
    .then(({ data }) => { if (!signal.aborted) setMonths(data); }), []);
  useEffect(() => {
    const c = new AbortController();
    loadMonths(c.signal).catch(reason => { if (!c.signal.aborted) setError(errorText(reason, 'No se pudo obtener la lista de meses.')); });
    return () => c.abort();
  }, [loadMonths, attempt]);

  // Newest first, as the API sends them. Without a valid month in the URL: the last closed one.
  const options = months?.meses ?? [];
  const askedMonth = params.get('mes');
  const month = options.find(m => m.mes === askedMonth)?.mes ?? options.find(m => m.estado_mes === 'cerrado')?.mes ?? options[0]?.mes ?? null;

  const loadReport = useCallback((signal: AbortSignal) => request<{ data: Report }>(`${BASE}/meses/${month}`, { signal })
    .then(({ data }) => { if (!signal.aborted) { setReport(data); setConsultedOn(new Date()); } }), [month]);
  useEffect(() => {
    if (!month) return;
    const c = new AbortController();
    setError('');
    loadReport(c.signal).catch(reason => { if (!c.signal.aborted) { setReport(null); setError(errorText(reason, 'No se pudo obtener el reporte.')); } });
    return () => c.abort();
  }, [month, loadReport, attempt]);

  // Only the report of the selected month is ever shown: never figures of one month under the name of another.
  const shown = report && report.mes === month ? report : null;
  // While a calculation is pending or running, refresh quietly, as the current page does.
  const working = !!shown?.solicitud;
  useEffect(() => {
    if (!working) return;
    const c = new AbortController();
    const id = window.setInterval(() => {
      loadReport(c.signal).catch(() => undefined);
      loadMonths(c.signal).catch(() => undefined);
    }, 10000);
    return () => { window.clearInterval(id); c.abort(); };
  }, [working, loadReport, loadMonths]);

  const asked = readContext(params);
  const changeMonth = (next: string) => setParams(writeContext(next, asked));
  const canExport = !!shown?.calculo?.integridad_verificada;

  const general = shown?.resumen.find(row => row.nivel === 'GENERAL');
  const selectedArea = shown && asked.area !== undefined
    ? shown.resumen.find(row => row.nivel === 'AREA' && row.area === asked.area)
    : undefined;
  const lowestArea = shown?.resumen.filter(row => row.nivel === 'AREA' && row.disponibilidad !== null)
    .sort((a, b) => Number(a.disponibilidad) - Number(b.disponibilidad))[0];
  const showAreaKpi = !!selectedArea || !!(lowestArea && Number(lowestArea.disponibilidad) < 100);
  const navigate = (context: Context) => { if (shown) setParams(writeContext(shown.mes, context)); };

  return <section className="network-admin orion-monthly omx" aria-busy={!shown && !error}>
    <header className="omx-page-header"><div><h1>Reporte mensual de disponibilidad</h1>
      {shown?.calculo && <p className="omx-period-subtitle" title={`Periodo del ${orionTime(shown.calculo.periodo.local_desde)} al ${orionTime(shown.calculo.periodo.local_hasta)}`}>{periodSubtitle(shown)}</p>}</div>
      <div className="omx-export">
        {shown?.calculo && consultedOn && <small>Consultado el {consultedAt.format(consultedOn)}</small>}
        <button type="button" onClick={() => setExportOpen(true)} disabled={!canExport} aria-haspopup="dialog"
          title={canExport ? `Elige qué exportar del reporte de ${month} en PDF` : 'Todavía no hay un reporte de este mes'}>Exportar PDF</button>
      </div>
    </header>

    {month && <div className="omd-toolbar omx-controls">
      <MonthPicker value={month} min={months?.primer_mes ?? month} max={months?.mes_actual ?? month} onChange={changeMonth} />
    </div>}

    {error && <div role="alert" className="omx-alert">{error} <button type="button" onClick={() => { setError(''); setAttempt(a => a + 1); }}>Reintentar</button></div>}
    {!shown && !error && <p role="status">Cargando reporte…</p>}

    {shown?.estado_mes === 'provisional' && shown.calculo && <div className="omx-state" role="status"><Clock size={18} aria-hidden="true" /><div>
      <strong>Mes provisional</strong>Datos hasta el {orionTime(shown.calculo.periodo.local_hasta)}{shown.mes_en_curso ? '; los valores cambiarán.' : '; el cálculo del mes completo está pendiente.'}
    </div></div>}
    {shown?.estado_mes === 'sin_calculo' && <div className="omx-state" role="status"><CircleSlash size={18} aria-hidden="true" /><div>
      <strong>Sin calcular</strong>{shown.solicitud ? `El cálculo está ${shown.solicitud.estado === 'en_proceso' ? 'en proceso' : 'pendiente'}; aparecerá aquí en cuanto termine.`
        : 'Este mes todavía no se ha calculado. SIALU lo calcula automáticamente.'}
      {shown.ultimo_fallo && ` Último intento fallido: ${shown.ultimo_fallo.motivo ?? 'sin motivo registrado'}`}
    </div></div>}
    {shown?.calculo && !shown.calculo.integridad_verificada && <p role="alert" className="omx-alert">El contenido guardado no coincide con su huella; no uses estas cifras hasta que se revise.</p>}
    {shown?.calculo && <section className="omx-kpi-summary" aria-label="Resumen del reporte mensual">
      <dl className={`omx-metrics${showAreaKpi ? '' : ' is-two'}`}>
        <div className="is-general"><dt>Disponibilidad general</dt>
          <dd>{summaryPercent(general?.disponibilidad)}</dd><small>Promedio mensual</small></div>
        {selectedArea ? <div className="is-area"><dt>Disponibilidad del área</dt>
          <dd>{summaryPercent(selectedArea.disponibilidad)}</dd><small>{areaName(selectedArea.area)}</small></div>
          : lowestArea && Number(lowestArea.disponibilidad) < 100 && <div className="is-area"><dt>Área con disponibilidad más baja</dt>
            <dd>{summaryPercent(lowestArea.disponibilidad)}</dd><small>{areaName(lowestArea.area)}</small></div>}
        <div className="is-coverage"><dt>Nodos con datos</dt>
          <dd>{shown.calculo.conteos.con_datos} <span>de {shown.calculo.conteos.total}</span></dd>
          <small>{shown.calculo.conteos.sin_datos > 0 ? `${shown.calculo.conteos.sin_datos} sin registros` : 'Todos con registros'}</small></div>
      </dl>
    </section>}
    {shown?.calculo && <MonthlyExplorer report={shown} asked={asked} navigate={navigate} />}
    {exportOpen && shown?.calculo && <MonthlyPdfExportDialog key={shown.mes} report={shown}
      onClose={() => setExportOpen(false)} onStale={() => setAttempt(value => value + 1)} />}
  </section>;
}
