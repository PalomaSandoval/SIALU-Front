import { CircleSlash, Clock } from 'lucide-react';
import type { Report } from './OrionMonthlyAvailability.tsx';
import { orionTime } from '../monthlyExplorer.ts';

/** State of the selected month: provisional, not calculated yet, or with a failed integrity check. */
export function MonthlyStateNotices({ report: shown }: { report: Report }) {
  return <>
    {shown?.estado_mes === 'provisional' && shown.calculo && <div className="omx-state" role="status"><Clock size={18} aria-hidden="true" /><div>
      <strong>Mes provisional</strong>Datos hasta el {orionTime(shown.calculo.periodo.local_hasta)}{shown.mes_en_curso ? '; los valores cambiarán.' : '; el cálculo del mes completo está pendiente.'}
    </div></div>}
    {shown?.estado_mes === 'sin_calculo' && <div className="omx-state" role="status"><CircleSlash size={18} aria-hidden="true" /><div>
      <strong>Sin calcular</strong>{shown.solicitud ? `El cálculo está ${shown.solicitud.estado === 'en_proceso' ? 'en proceso' : 'pendiente'}; aparecerá aquí en cuanto termine.`
        : 'Este mes todavía no se ha calculado. SIALU lo calcula automáticamente.'}
      {shown.ultimo_fallo && ` Último intento fallido: ${shown.ultimo_fallo.motivo ?? 'sin motivo registrado'}`}
    </div></div>}
    {shown?.calculo && !shown.calculo.integridad_verificada && <p role="alert" className="omx-alert">El contenido guardado no coincide con su huella; no uses estas cifras hasta que se revise.</p>}
  </>;
}
