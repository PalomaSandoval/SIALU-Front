import CatalogList from '../../../../components/catalogos/CatalogList.tsx';
import { circuitSearchText, switchLabel } from '../types.ts';
import type { Circuit } from '../types.ts';

interface Props {
  items: Circuit[]; nodeNames: Readonly<Record<number, string>>; loading: boolean; busy: boolean; error: string; onRetry: () => void;
  onEdit: (item: Circuit) => void; onDeactivate: (item: Circuit) => Promise<void>;
}
export default function CircuitsList({ items, nodeNames, loading, busy, error, onRetry, onEdit, onDeactivate }: Props) {
  const nodes = (circuit: Circuit) => !circuit.nodos.length
    ? <span className="oc-muted">Sin Node ID asociado</span>
    : <ul className="oc-nodes">{circuit.nodos.map(link => <li key={link.id} className={link.vigente ? '' : 'inactive'}>
      <span className="oc-node-id">{switchLabel(link.node_id, nodeNames)} · Node ID {link.node_id}</span>
      {!link.vigente && <span className="oc-badge">Asociación inactiva</span>}
    </li>)}</ul>;

  return <CatalogList items={items} loading={loading} busy={busy} error={error} onRetry={onRetry} pageSize={10}
    getKey={item => item.id} getTitle={item => item.enlace} getSubtitle={item => item.proveedor}
    getSearchText={item => `${circuitSearchText(item)} ${item.nodos.map(link => nodeNames[link.node_id] || '').join(' ')}`} isActive={item => item.vigente}
    onEdit={onEdit} canEdit={item => item.vigente} onToggle={onDeactivate} canToggle={item => item.vigente}
    details={[
      { key: 'cid', label: 'CID', value: item => item.cid },
      { key: 'capacidad', label: 'Capacidad', value: item => `${item.capacidad_mbps.toLocaleString('es-MX')} Mbps` },
      { key: 'nodos', label: 'Nombre del Switch (Orion)', value: nodes },
    ]}
    labels={{ title: 'Circuitos', singular: 'circuito', plural: 'circuitos', all: 'Todos', active: 'Vigentes', inactive: 'Inactivos',
      activeState: 'Vigente', inactiveState: 'Inactivo', empty: 'No hay circuitos que coincidan', search: 'Buscar por enlace, CID, switch o Node ID' }} />;
}
