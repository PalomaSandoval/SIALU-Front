import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, request } from '../../../services/api.ts';
import type { Report } from '../../reporteMensual/components/OrionMonthlyAvailability.tsx';
import { MonthlyAvailabilityChart } from '../../reporteMensual/components/MonthlyAvailabilityChart.tsx';
import { AREAS_CHART_TITLE, buildView, dayStates, monthName, monthOnly } from '../../reporteMensual/monthlyExplorer.ts';
import '../../../styles/catalog-admin.css';
import '../../reporteMensual/orion-monthly-availability.css';
import '../../reporteMensual/orion-monthly-explorer.css';

const BASE = '/monitoreo/disponibilidad/reporte-mensual';

/** The calendar month before today's, as "YYYY-MM" (January → December of the previous year). */
export function previousMonth(today = new Date()): string {
  const date = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function errorText(reason: unknown): string {
  if (!(reason instanceof ApiError)) return reason instanceof Error ? reason.message : 'No se pudo obtener el reporte.';
  if (reason.status === 0) return 'No se pudo conectar con SIALU API.';
  if (reason.status === 401 || reason.status === 419) return 'Tu sesión de SIALU expiró. Vuelve a iniciar sesión.';
  return reason.message || 'No se pudo obtener el reporte.';
}

/**
 * «Disponibilidad diaria por área» of the previous calendar month, for the dashboard: the same chart, data and
 * view (areas level) as Reporte mensual, inside the same card and styles so it is drawn at the same size.
 */
export default function PreviousMonthAreasChart() {
  const [month] = useState(previousMonth);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const load = useCallback((signal: AbortSignal) => request<{ data: Report }>(`${BASE}/meses/${month}`, { signal })
    .then(({ data }) => { if (!signal.aborted) setReport(data); }), [month]);
  useEffect(() => {
    const c = new AbortController();
    setError('');
    load(c.signal).catch(reason => { if (!c.signal.aborted) { setReport(null); setError(errorText(reason)); } });
    return () => c.abort();
  }, [load, attempt]);
  // While the month's calculation is pending or running, refresh quietly, as Reporte mensual does.
  const working = !!report?.solicitud;
  useEffect(() => {
    if (!working) return;
    const c = new AbortController();
    const id = window.setInterval(() => { load(c.signal).catch(() => undefined); }, 10000);
    return () => { window.clearInterval(id); c.abort(); };
  }, [working, load]);

  const shown = report?.mes === month && report.calculo ? report : null;
  const view = useMemo(() => shown ? buildView(shown, {}) : null, [shown]);
  const states = useMemo(() => shown ? dayStates(shown) : [], [shown]);
  const label = monthName(month);
  // Opens Reporte mensual on the same month this card shows.
  const detail = <Link className="monitoring-detail-link" to={`/servicios/orion/reporte-mensual?${new URLSearchParams({ mes: month })}`}
    aria-label={`Ver detalle del reporte mensual de ${label}`}>Ver detalle <span aria-hidden="true">→</span></Link>;

  const heading = <><h2 id="omx-chart-title">{AREAS_CHART_TITLE}</h2>
    <p><span className="omx-month-name">{label}</span>
      {shown?.provisional && <span className="omx-badge"><Clock size={13} aria-hidden="true" />Provisional</span>}</p></>;
  const message = (text: string, role: 'status' | 'alert' = 'status') => <>
    <div className="omx-card-head"><div>{heading}</div>{detail}</div>
    <p className="omx-findings-empty" role={role}>{text}
      {role === 'alert' && <> <button type="button" onClick={() => setAttempt(a => a + 1)}>Reintentar</button></>}</p>
  </>;

  return <section className="network-admin omx monitoring-availability" aria-labelledby="omx-chart-title">
    <div className="omx-card omx-chart-card">
      {error ? message(error, 'alert')
        : !report ? message('Cargando reporte…')
        : !shown ? message(report.solicitud ? `El cálculo de ${label} está ${report.solicitud.estado === 'en_proceso' ? 'en proceso' : 'pendiente'}; aparecerá aquí en cuanto termine.`
          : `${label[0].toUpperCase()}${label.slice(1)} todavía no se ha calculado.`)
        : view && view.series.length ? <MonthlyAvailabilityChart series={view.series} states={states} monthLabel={monthOnly(month)}
          label={`${AREAS_CHART_TITLE}, ${label}`} heading={heading} link={detail} />
        : message('No hay áreas en este reporte.')}
    </div>
  </section>;
}
