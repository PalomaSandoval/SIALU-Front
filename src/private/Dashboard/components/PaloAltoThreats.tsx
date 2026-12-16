import { useSearchParams } from 'react-router-dom';
import ThreatSeverityPanel from './ThreatSeverityPanel.tsx';
import ThreatsBySeverity from './ThreatsBySeverity.tsx';
import { useThreatPeriod } from '../useThreatPeriod.tsx';
import '../monitoreo.css';

/** General Palo Alto page: the dashboard's severity chart and period selector, on its own. */
function PaloAltoOverview() {
  const { period, scope, controls } = useThreatPeriod();
  return <section className="monitoring-page" aria-labelledby="palo-alto-title">
    <header className="monitoring-header">
      <div className="monitoring-heading">
        <h1 id="palo-alto-title">Severidad de amenazas</h1>
        <p>Eventos de amenaza de Palo Alto por severidad. Elige una severidad para ver sus amenazas.</p>
      </div>
    </header>
    <ThreatSeverityPanel period={period} scope={scope} controls={controls} />
  </section>;
}

/** /monitoreo/amenazas: the general page, or the detail of one severity when `severidad` is present. */
export default function PaloAltoThreats() {
  const [params] = useSearchParams();
  return params.has('severidad') ? <ThreatsBySeverity /> : <PaloAltoOverview />;
}
