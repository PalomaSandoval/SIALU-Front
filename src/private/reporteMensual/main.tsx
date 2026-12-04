import { useCallback, useEffect, useState } from 'react';
import { CircleSlash, Clock } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, request } from '../../services/api.ts';
import { MonthPicker } from './components/OrionMonthlyAvailability.tsx';
import type { Report } from './components/OrionMonthlyAvailability.tsx';
import { MonthlyExplorer } from './components/MonthlyExplorer.tsx';
import { MonthlyPdfExportMenu } from './components/MonthlyPdfExportMenu.tsx';
import { viewSelection } from './pdf/monthlyPdfExport.ts';
import { useMonthlyPdfExport } from './pdf/useMonthlyPdfExport.ts';
import { areaName, buildView, monthOnly, readContext, writeContext } from './monthlyExplorer.ts';
import type { Context } from './monthlyExplorer.ts';
import '../catalogos/catalog-admin.css';
import './orion-monthly-availability.css';
import './orion-monthly-explorer.css';

type Months = { primer_mes: string; mes_actual: string; meses: { mes: string; estado_mes: Report['estado_mes'] }[] };

const BASE = '/monitoreo/disponibilidad/reporte-mensual';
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

/**
 * Orion → Reporte mensual (the only monthly report page; /reporte-mensual-general redirects here):
 * KPIs, daily line chart, monthly bars and detail table, all from one view of the monthly report endpoint.
 */
export default function OrionMonthlyExplorer() {
  const [params, setParams] = useSearchParams();
  const [months, setMonths] = useState<Months | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [consultedOn, setConsultedOn] = useState<Date | null>(null);
  const reloadStale = useCallback(() => setAttempt(value => value + 1), []);
  const pdf = useMonthlyPdfExport(reloadStale);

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
  const canExport = !!shown?.calculo?.integridad_verificada && !(asked.table === 'explore' && asked.area === undefined);

  const general = shown?.resumen.find(row => row.nivel === 'GENERAL');
  const selectedArea = shown && asked.area !== undefined
    ? shown.resumen.find(row => row.nivel === 'AREA' && row.area === asked.area)
    : undefined;
  const lowestArea = shown?.resumen.filter(row => row.nivel === 'AREA' && row.disponibilidad !== null)
    .sort((a, b) => Number(a.disponibilidad) - Number(b.disponibilidad))[0];
  const showAreaKpi = !!selectedArea || !!(lowestArea && Number(lowestArea.disponibilidad) < 100);
  const navigate = (context: Context) => { if (shown) setParams(writeContext(shown.mes, context)); };

  return <section className="network-admin orion-monthly omx" aria-busy={!shown && !error}>
    <header className="omx-page-header"><div><h1>Reporte Mensual de Disponibilidad</h1>
      {shown?.calculo && <p className="omx-period-subtitle" title={`Periodo del ${orionTime(shown.calculo.periodo.local_desde)} al ${orionTime(shown.calculo.periodo.local_hasta)}`}>{periodSubtitle(shown)}</p>}</div>
      <div className="omx-export">
        {shown?.calculo && consultedOn && <small>Consultado el {consultedAt.format(consultedOn)}</small>}
        <MonthlyPdfExportMenu disabled={!canExport} busy={pdf.busy}
          onExport={withCharts => { if (shown) void pdf.exportPdf(shown, viewSelection(buildView(shown, asked).context), withCharts); }} />
      </div>
    </header>
    {pdf.error && <p role="alert" className="omx-alert">{pdf.error}</p>}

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
  </section>;
}
