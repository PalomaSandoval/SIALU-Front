import type { Report } from './OrionMonthlyAvailability.tsx';
import { areaName } from '../monthlyExplorer.ts';
import type { Context } from '../monthlyExplorer.ts';

const summaryPercent = (value: string | null | undefined) => value == null ? 'Sin datos' : `${Number(value).toFixed(2)}%`;

/** KPIs of the monthly report: general availability, selected (or lowest) area and node coverage. */
export function MonthlyKpiSummary({ report: shown, asked }: { report: Report; asked: Context }) {
  if (!shown.calculo) return null;
  const general = shown?.resumen.find(row => row.nivel === 'GENERAL');
  const selectedArea = shown && asked.area !== undefined
    ? shown.resumen.find(row => row.nivel === 'AREA' && row.area === asked.area)
    : undefined;
  const lowestArea = shown?.resumen.filter(row => row.nivel === 'AREA' && row.disponibilidad !== null)
    .sort((a, b) => Number(a.disponibilidad) - Number(b.disponibilidad))[0];
  const showAreaKpi = !!selectedArea || !!(lowestArea && Number(lowestArea.disponibilidad) < 100);
  return <section className="omx-kpi-summary" aria-label="Resumen del reporte mensual">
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
    </section>;
}
