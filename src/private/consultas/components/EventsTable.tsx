import type { EventRow } from '../types.ts';

export default function EventsTable({ rows }: { rows: EventRow[] }) {
  return <div className="network-table"><table><thead><tr><th>Fecha (UTC)</th><th>IP de origen / zona</th><th>IP de destino / zona</th><th>Tipo / severidad</th><th>Acción</th><th>Fuente / firewall</th></tr></thead><tbody>{rows.map(row => <tr key={`${row.IdEvento}-${row.FechaEvento}`}><td>{row.FechaEvento}</td><td>{row.IPOrigen || 'Sin IP'}<small>{row.ZonaOrigen || 'Sin zona'}</small></td><td>{row.IPDestino || 'Sin IP'}<small>{row.ZonaDestino || 'Sin zona'}</small></td><td>{row.TipoEventoOrigen || 'Sin tipo'}<small>{row.Severidad || 'Sin severidad'}</small></td><td>{row.Accion || 'Sin acción'}</td><td>{row.Fuente}<small>Serie: {row.Serial || 'Sin identificar'}</small></td></tr>)}</tbody></table></div>;
}
