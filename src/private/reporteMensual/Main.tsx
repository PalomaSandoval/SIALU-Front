import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, request } from '../../services/api.ts';
import { MonthPicker } from './components/OrionMonthlyAvailability.tsx';
import type { Report } from './components/OrionMonthlyAvailability.tsx';
import { MonthlyExplorer } from './components/MonthlyExplorer.tsx';
import { MonthlyPdfExportMenu } from './components/MonthlyPdfExportMenu.tsx';
import { viewSelection } from './pdf/monthlyPdfExport.ts';
import { useMonthlyPdfExport } from './pdf/useMonthlyPdfExport.ts';
import { MonthlyStateNotices } from './components/MonthlyStateNotices.tsx';
import { MonthlyKpiSummary } from './components/MonthlyKpiSummary.tsx';
import { buildView, monthOnly, orionTime, readContext, writeContext } from './monthlyExplorer.ts';
import type { Context } from './monthlyExplorer.ts';
import '../../styles/catalog-admin.css';
import './orion-monthly-availability.css';
import './orion-monthly-explorer.css';

type Months = { primer_mes: string; mes_actual: string; meses: { mes: string; estado_mes: Report['estado_mes'] }[] };

const BASE = '/monitoreo/disponibilidad/reporte-mensual';
const consultedAt = new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const periodSubtitle = (report: Report) => `1–${report.dias_mes} ${monthOnly(report.mes).slice(0, 3)} ${report.mes.slice(0, 4)}`;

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

    {shown && <MonthlyStateNotices report={shown} />}
    {shown?.calculo && <MonthlyKpiSummary report={shown} asked={asked} />}
    {shown?.calculo && <MonthlyExplorer report={shown} asked={asked} navigate={navigate} />}
  </section>;
}
