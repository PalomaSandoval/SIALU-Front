import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { ApiError, request } from '../../services/api.ts';
import { MonthlyPdfExportDialog } from './MonthlyPdfExportDialog.tsx';
import '../catalogos/catalog-admin.css';
import './orion-monthly-availability.css';

type DayInfo = { dia: number; estado: 'completo' | 'en_curso' | 'futuro' };
/** Percentages arrive as strings with three decimals ("44.220"); null = no records («s/d»). */
type DayValues = Record<string, string | null>;
type Summary = { orden: number; nivel: 'GENERAL' | 'AREA' | 'GRUPO'; area: string | null; grupo: string | null; total_nodos: number; con_datos: number; sin_datos: number; disponibilidad: string | null; caida_por_dia: DayValues };
type NodeRow = { node_id: number; nombre: string | null; area: string | null; grupo: string | null; estado: 'con_datos' | 'sin_datos'; registros: number; disponibilidad: string | null; caida_por_dia: DayValues };
type Calculation = {
  id: number; fin: string | null; hash: string; integridad_verificada: boolean; registros: number; advertencias: string[];
  periodo: { local_desde: string; local_hasta: string; local_fin_mes: string; utc_desde: string; utc_hasta: string };
  conteos: { total: number; con_datos: number; sin_datos: number };
};
export type Report = {
  mes: string; dias_mes: number; mes_en_curso: boolean; estado_mes: 'cerrado' | 'provisional' | 'sin_calculo'; provisional: boolean; fuente: string; version: string;
  solicitud: null | { estado: string; solicitada: string | null };
  ultimo_fallo: null | { fin: string | null; motivo: string | null };
  calculo: null | Calculation;
  dias: DayInfo[]; resumen: Summary[]; nodos: NodeRow[];
};
type Months = { primer_mes: string; mes_actual: string };

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const localTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const localTime24 = new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const when = (iso: string | null) => iso ? localTime.format(new Date(iso)) : '—';
/** "2026-11-23 14:45:59" (Orion local time, as stored) → "23/11/2026 14:45". */
const orionTime = (local: string) => `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} ${local.slice(11, 16)}`;
const BASE = '/monitoreo/disponibilidad/reporte-mensual';
const GROUP_SEPARATOR = '\u001f';
const groupKey = (area: string | null, grupo: string | null) => `${area ?? '(sin área)'}${GROUP_SEPARATOR}${grupo ?? '(sin grupo)'}`;
const areaKey = (area: string | null) => JSON.stringify([area]);
const filterGroupKey = (area: string | null, grupo: string | null) => JSON.stringify([area, grupo]);
export const filterMonthlySummaries = (summaries: Summary[], area: string, group: string) => summaries.filter(s =>
  s.nivel !== 'GENERAL' && (!area || areaKey(s.area) === area) && (!group || (s.nivel === 'GRUPO' && filterGroupKey(s.area, s.grupo) === group)));

/** Same text as the PDF: three decimals followed directly by «%». */
export const percent = (value: string | null, none: string) => value === null ? none : `${value}%`;
const tablePercent = (value: string | null) => percent(value, 'Sin datos');
const availabilityClass = (value: string | null) => value === '100.000' ? ' is-full' : value === '0.000' ? ' is-unavailable' : '';
const counts = (s: Summary) => [`${s.con_datos} de ${s.total_nodos} nodos con registros`, s.sin_datos ? `${s.sin_datos} sin datos` : ''].filter(Boolean).join(' · ');

// Before the first answer of the API: Orion's local time is UTC-6 in this installation.
function fallbackMonth(offset: number): string {
  const now = new Date(Date.now() - 6 * 3600 * 1000);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function MonthPicker({ value, min, max, onChange }: { value: string; min: string; max: string; onChange: (month: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const [showYears, setShowYears] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstYear = Number(min.slice(0, 4));
  const lastYear = Number(max.slice(0, 4));
  const availableYears = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [open]);

  return <div className="omd-month-picker" ref={container}>
    <span className="omd-month-label">Mes</span>
    <button ref={trigger} type="button" className="omd-month-trigger" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { setYear(Number(value.slice(0, 4))); setShowYears(false); setOpen(current => !current); }}>
      <CalendarDays size={17} aria-hidden="true" />
      <span>{MONTH_NAMES[Number(value.slice(5, 7)) - 1]} {value.slice(0, 4)}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <div className="omd-month-popover" role="dialog" aria-label="Seleccionar mes">
      <div className="omd-month-year">
        <button type="button" aria-label="Año anterior" disabled={year <= firstYear} onClick={() => setYear(current => current - 1)}><ChevronLeft size={18} /></button>
        <button type="button" className="omd-year-trigger" aria-label={`Elegir año; actual ${year}`} aria-expanded={showYears}
          onClick={() => setShowYears(current => !current)}>{year}</button>
        <button type="button" aria-label="Año siguiente" disabled={year >= lastYear} onClick={() => setYear(current => current + 1)}><ChevronRight size={18} /></button>
      </div>
      {showYears ? <div className="omd-year-grid" aria-label="Años disponibles">
        {availableYears.map(candidate => <button key={candidate} type="button" aria-pressed={candidate === year}
          onClick={() => { setYear(candidate); setShowYears(false); }}>{candidate}</button>)}
      </div> : <div className="omd-month-grid">
        {MONTH_SHORT.map((label, index) => {
          const candidate = `${year}-${String(index + 1).padStart(2, '0')}`;
          return <button key={candidate} type="button" disabled={candidate < min || candidate > max}
            aria-label={`${MONTH_NAMES[index]} ${year}`} aria-pressed={candidate === value}
            onClick={() => { onChange(candidate); setOpen(false); trigger.current?.focus(); }}>{label}</button>;
        })}
      </div>}
    </div>}
  </div>;
}
function errorText(reason: unknown, fallback: string): string {
  if (!(reason instanceof ApiError)) return reason instanceof Error ? reason.message : fallback;
  if (reason.status === 0) return 'No se pudo conectar con SIALU API.';
  if (reason.status === 401 || reason.status === 419) return 'Tu sesión de SIALU expiró. Vuelve a iniciar sesión.';
  return reason.message || fallback;
}

function DayCell({ value, info }: { value: string | null | undefined; info: DayInfo | undefined }) {
  if (value === null || value === undefined) {
    const title = info?.estado === 'futuro' ? 'El día aún no transcurre' : 'Sin registros de Orion.ResponseTime este día';
    return <td className="omd-day is-sd" title={title}>s/d</td>;
  }
  const thousandths = 100000 - Number(value.replace('.', ''));
  const availability = `${Math.trunc(thousandths / 1000)}.${String(thousandths % 1000).padStart(3, '0')}`;
  const n = thousandths / 1000;
  const display = availability.slice(0, -2);
  const kind = n === 0 ? 'is-unavailable' : n === 100 ? 'is-available' : 'is-hit';
  return <td className={`omd-day ${kind}${info?.estado === 'en_curso' ? ' is-partial' : ''}`}
    title={info?.estado === 'en_curso' ? 'Día en curso: valor parcial hasta la consulta' : `Disponibilidad del día: ${availability}%`}>{n === 100 ? '' : display}</td>;
}

/** The report of a month with a calculation: figures, legend and table (also rendered by scripts/check-monthly-report.mjs). */
export function MonthlyReportTable({ report, calculo, isAdmin = false }: { report: Report; calculo: Calculation; isAdmin?: boolean }) {
  const [selectedArea, setSelectedArea] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const areas = report.resumen.filter(s => s.nivel === 'AREA');
  const groups = report.resumen.filter(s => s.nivel === 'GRUPO' && (!selectedArea || areaKey(s.area) === selectedArea));
  const visibleSummaries = filterMonthlySummaries(report.resumen, selectedArea, selectedGroup);
  const days = Array.from({ length: report.dias_mes }, (_, i) => i + 1);
  const info = new Map(report.dias.map(d => [d.dia, d]));
  const general = report.resumen.find(s => s.nivel === 'GENERAL');
  const warnings = calculo.advertencias.filter(w => !w.startsWith('Orion.ResponseTime tiene registros de NodeID que ya no están en Orion.Nodes'));
  const nodesByGroup = new Map<string, NodeRow[]>();
  report.nodos.forEach(n => { const k = groupKey(n.area, n.grupo); nodesByGroup.set(k, [...(nodesByGroup.get(k) ?? []), n]); });

  return <>
    <section className="omd-summary" aria-label="Resumen del reporte mensual">
      <p className="omd-summary-month">{MONTH_NAMES[Number(report.mes.slice(5, 7)) - 1]} {report.mes.slice(0, 4)}</p>
      <dl className="omd-summary-cards">
        <div className="omd-summary-card is-availability"><dt>Disponibilidad general{selectedArea || selectedGroup ? ' (sin filtrar)' : ''}</dt><dd className={general?.disponibilidad === null || !general ? 'is-empty' : availabilityClass(general.disponibilidad)}>{general ? percent(general.disponibilidad, 'Sin datos') : '—'}</dd><small>Promedio mensual</small></div>
        <div className="omd-summary-card is-total"><dt>Nodos monitoreados</dt><dd>{calculo.conteos.total}</dd><small>Total</small></div>
        <div className="omd-summary-card is-records"><dt>Nodos con registros</dt><dd>{calculo.conteos.con_datos}</dd></div>
        <div className="omd-summary-card is-missing"><dt>Nodos sin registros</dt><dd>{calculo.conteos.sin_datos}</dd></div>
      </dl>
      {report.estado_mes === 'cerrado' && <div className="omd-summary-period">
        <span>Periodo del {orionTime(calculo.periodo.local_desde)} al {orionTime(calculo.periodo.local_hasta)}</span>
        <span>Consultado el {localTime24.format(new Date())}</span>
      </div>}
    </section>
    {!calculo.integridad_verificada && <p className="omd-error">El contenido guardado no coincide con su huella; no se puede exportar.</p>}
    <div className="omd-filters" aria-label="Filtrar tabla por área y grupo">
      <label>Área<select value={selectedArea} onChange={e => { setSelectedArea(e.target.value); setSelectedGroup(''); }}>
        <option value="">Todas las áreas</option>
        {areas.map(s => <option key={areaKey(s.area)} value={areaKey(s.area)}>{s.area ?? 'Sin área'}</option>)}
      </select></label>
      <label>Grupo<select value={selectedGroup} onChange={e => setSelectedGroup(e.target.value)}>
        <option value="">Todos los grupos</option>
        {groups.map(s => <option key={filterGroupKey(s.area, s.grupo)} value={filterGroupKey(s.area, s.grupo)}>{selectedArea ? (s.grupo ?? 'Sin grupo') : `${s.area ?? 'Sin área'} / ${s.grupo ?? 'Sin grupo'}`}</option>)}
      </select></label>
      {(selectedArea || selectedGroup) && <button type="button" onClick={() => { setSelectedArea(''); setSelectedGroup(''); }}>Limpiar filtros</button>}
      <p className="omd-guide">Una celda en blanco equivale a 100% de disponibilidad; s/d significa sin datos.</p>
    </div>
    <div className="omd-table-wrap"><table className="omd-table">
      <thead>
        <tr className="omd-h1">
          <th rowSpan={2} className="omd-sticky omd-c1">Área</th><th rowSpan={2} className="omd-sticky omd-c2">Grupo</th><th rowSpan={2} className="omd-sticky omd-c3">Nodo</th>
          <th colSpan={report.dias_mes} className="omd-span">Disponibilidad por día (%)</th>
          <th rowSpan={2} className="omd-pct">Disponibilidad mensual</th>
        </tr>
        <tr className="omd-h2">{days.map(d => <th key={d} className={`omd-day${info.get(d)?.estado === 'futuro' ? ' is-future' : ''}`}
          title={info.get(d)?.estado === 'en_curso' ? 'Día en curso' : info.get(d)?.estado === 'futuro' ? 'Aún no transcurre' : `Disponibilidad del día ${d}`}>{d}</th>)}</tr>
      </thead>
      <tbody>
        {visibleSummaries.map(s => <Fragment key={s.orden}>
          <tr className={s.nivel === 'AREA' ? 'omd-area' : 'omd-group'}>
            <td className="omd-sticky omd-c1">{s.area ?? 'Sin área'}</td>
            <td className="omd-sticky omd-c2">{s.nivel === 'AREA' ? '' : s.grupo ?? 'Sin grupo'}</td>
            <td className="omd-sticky omd-c3">{s.nivel === 'AREA' ? 'Resumen del área' : 'Resumen del grupo'}<small>{counts(s)}</small></td>
            {days.map(d => <DayCell key={d} value={s.caida_por_dia[String(d)]} info={info.get(d)} />)}
            <td className={`omd-pct${availabilityClass(s.disponibilidad)}`}>{tablePercent(s.disponibilidad)}</td>
          </tr>
          {s.nivel === 'GRUPO' && (nodesByGroup.get(groupKey(s.area, s.grupo)) ?? []).map(n => <tr key={n.node_id} data-node={n.node_id}>
            <td className="omd-sticky omd-c1" aria-label={`Área: ${n.area ?? 'Sin área'}`} />
            <td className="omd-sticky omd-c2" aria-label={`Grupo: ${n.grupo ?? 'Sin grupo'}`} />
            <td className="omd-sticky omd-c3">{n.nombre ?? 'Nodo sin nombre'} <small>#{n.node_id}</small></td>
            {days.map(d => <DayCell key={d} value={n.caida_por_dia[String(d)]} info={info.get(d)} />)}
            <td className={`omd-pct${availabilityClass(n.disponibilidad)}`}>{n.disponibilidad === null ? <i title="Sin registros de Orion.ResponseTime en el periodo">Sin datos</i> : tablePercent(n.disponibilidad)}</td>
          </tr>)}
        </Fragment>)}
      </tbody>
    </table></div>
    {isAdmin && warnings.length > 0 && <ul className="omd-legend">{warnings.map(w => <li key={w}>{w}</li>)}</ul>}
  </>;
}

/** Orion → Reporte mensual: availability % per day and month, from Orion.ResponseTime. */
export default function OrionMonthlyAvailability() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMonth = searchParams.get('mes');
  const linkedMonth = requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : null;
  const isAdmin = session?.data.TipoUsuario.trim().toUpperCase() === 'ADMINISTRADOR';
  const [months, setMonths] = useState<Months | null>(null);
  const [month, setMonth] = useState(() => linkedMonth ?? fallbackMonth(-1));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  useEffect(() => { if (linkedMonth) setMonth(linkedMonth); }, [linkedMonth]);

  const loadMonths = useCallback(() => {
    request<{ data: Months }>(`${BASE}/meses`).then(({ data }) => {
      setMonths(data);
      setMonth(current => current < data.primer_mes ? data.primer_mes : current > data.mes_actual ? data.mes_actual : current);
    }).catch(() => undefined);
  }, []);
  useEffect(loadMonths, [loadMonths]);

  const load = useCallback((signal?: AbortSignal, quiet = false) => {
    if (!quiet) { setLoading(true); setError(''); }
    request<{ data: Report }>(`${BASE}/meses/${month}`, { signal })
      .then(data => setReport(data.data))
      .catch(reason => { if (!signal?.aborted && !quiet) { setReport(null); setError(errorText(reason, 'No se pudo obtener el reporte.')); } })
      .finally(() => { if (!signal?.aborted && !quiet) setLoading(false); });
  }, [month]);

  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);

  // While a calculation of this month is pending or running, refresh quietly so the report appears when ready.
  const working = report?.mes === month && report.solicitud !== null;
  useEffect(() => {
    if (!working) return;
    const id = window.setInterval(() => { load(undefined, true); loadMonths(); }, 10000);
    return () => window.clearInterval(id);
  }, [working, load, loadMonths]);

  const shown = report && report.mes === month ? report : null;
  const canExport = !!shown?.calculo && shown.calculo.integridad_verificada;

  return <section className="network-admin orion-monthly">
    <header>
      <h1>Reporte General mensual de disponibilidad</h1>
      <button type="button" className="omd-export" onClick={() => setExportOpen(true)} disabled={loading || !canExport} aria-haspopup="dialog"
        title={canExport ? `Elige qué exportar del reporte de ${shown?.mes} en PDF` : 'Todavía no hay un reporte de este mes'}>Exportar PDF</button>
    </header>

    <div className="omd-toolbar">
      <MonthPicker value={month} min={months?.primer_mes ?? '2025-12'} max={months?.mes_actual ?? fallbackMonth(0)}
        onChange={next => { setMonth(next); setSearchParams({ mes: next }); }} />
    </div>

    {error && <p role="alert" className="omd-error">{error}</p>}
    {loading && <p role="status">Cargando…</p>}

    {shown && <>
      {shown.estado_mes === 'provisional' && shown.calculo && <div className="omd-state is-provisional" role="status">
        <strong>Mes en curso</strong>
        <span>Datos hasta el {orionTime(shown.calculo.periodo.local_hasta)}{shown.mes_en_curso ? '; los valores cambiarán.' : '; el cálculo del mes completo está pendiente.'}</span>
      </div>}
      {shown.estado_mes === 'sin_calculo' && <div className="omd-state is-sin_calculo" role="status">
        <strong>Sin calcular</strong>
        <span>{shown.solicitud ? `El cálculo está ${shown.solicitud.estado === 'en_proceso' ? 'en proceso' : 'pendiente'}; aparecerá aquí en cuanto termine.`
          : 'Este mes todavía no se ha calculado. SIALU lo calcula automáticamente.'}</span>
        {shown.ultimo_fallo && <span className="omd-error">Último intento fallido ({when(shown.ultimo_fallo.fin)}): {shown.ultimo_fallo.motivo}</span>}
      </div>}

      {shown.calculo && <MonthlyReportTable key={shown.mes} report={shown} calculo={shown.calculo} isAdmin={isAdmin} />}
      {exportOpen && shown.calculo && <MonthlyPdfExportDialog key={shown.mes} report={shown} onClose={() => setExportOpen(false)} onStale={() => load()} />}
    </>}
  </section>;
}
