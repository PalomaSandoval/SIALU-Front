import { FileDown } from 'lucide-react';
import ThreatSeverityPanel from './ThreatSeverityPanel.tsx';
import { useThreatPeriod } from './useThreatPeriod.tsx';
import PreviousMonthAreasChart from '../reporteMensual/components/PreviousMonthAreasChart.tsx';
import './monitoreo.css';

export default function MonitoreoMain() {
  const { period, scope, controls } = useThreatPeriod();
  const generated = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());

  return <section className="monitoring-page" aria-labelledby="monitoring-title">
    <header className="monitoring-header">
      <div className="monitoring-heading">
        <h1 id="monitoring-title">Resumen de Monitoreo</h1>
        <p className="monitoring-print-only">Generado el {generated} (hora local).</p>
      </div>
      <div className="monitoring-header-actions">
        <button className="monitoring-export" type="button" onClick={() => window.print()}>
          <FileDown size={17} aria-hidden="true" /> Exportar PDF
        </button>
      </div>
    </header>
    <PreviousMonthAreasChart />
    <ThreatSeverityPanel period={period} scope={scope} controls={controls} />
  </section>;
}
