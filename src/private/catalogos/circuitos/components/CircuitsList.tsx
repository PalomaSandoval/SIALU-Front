import { Trash2 } from 'lucide-react';
import CatalogList from '../../../../components/catalogos/CatalogList.tsx';
import { circuitSearchText } from '../types.ts';
import type { Circuit } from '../types.ts';

interface Props {
  items: Circuit[]; nodeNames: Readonly<Record<number, string>>; loading: boolean; busy: boolean; error: string; onRetry: () => void;
  onEdit: (item: Circuit) => void; onDeactivate: (item: Circuit) => Promise<void>;
  onReactivate: (item: Circuit) => Promise<void>; onDelete: (item: Circuit) => Promise<void>;
  /** Tab shown first: the main list (active circuits) unless told otherwise. */
  initialStatus?: 'active' | 'inactive';
}
/**
 * The main list shows active circuits; a deactivated one moves to «Inactivos», where it can still be deleted. Permanent
 * deletion is offered for both.
 */
export default function CircuitsList({ items, nodeNames, loading, busy, error, onRetry, onEdit, onDeactivate, onReactivate, onDelete, initialStatus = 'active' }: Props) {
  const nodes = (circuit: Circuit) => !circuit.nodos.length
    ? <span className="oc-muted">Sin Node ID asociado</span>
    : <ul className="oc-nodes">{circuit.nodos.map(link => <li key={link.id} className={link.vigente ? '' : 'inactive'}>
      <span className="oc-node-id">{nodeNames[link.node_id]?.trim() ? `${nodeNames[link.node_id].trim()} · Node ID ${link.node_id}` : `Node ID ${link.node_id} · Nombre no disponible`}</span>
      {!link.vigente && <span className="oc-badge">Asociación inactiva</span>}
    </li>)}</ul>;

  return <CatalogList items={items} loading={loading} busy={busy} error={error} onRetry={onRetry} pageSize={10}
    statuses={['active', 'inactive']} initialStatus={initialStatus}
    actions={[{ key: 'eliminar', label: 'Eliminar permanentemente', tone: 'danger', icon: <Trash2 size={18} aria-hidden="true" />, onClick: item => { void onDelete(item); } }]}
    getKey={item => item.id} getTitle={item => item.enlace} getSubtitle={item => item.proveedor}
    getSearchText={item => `${circuitSearchText(item)} ${item.nodos.map(link => nodeNames[link.node_id] || '').join(' ')}`} isActive={item => item.vigente}
    onEdit={onEdit} canEdit={item => item.vigente} onToggle={item => item.vigente ? onDeactivate(item) : onReactivate(item)}
    reactivateLabel="Reactivar"
    details={[
      { key: 'cid', label: 'CID', value: item => item.cid },
      { key: 'capacidad', label: 'Capacidad', value: item => `${item.capacidad_mbps.toLocaleString('es-MX')} Mbps` },
      { key: 'responsable', label: 'Nombre de responsable', value: item => item.nombre_responsable || '—' },
      { key: 'direccion', label: 'Dirección', value: item => item.direccion || '—' },
      { key: 'nodos', label: 'Nodo Orion', value: nodes },
    ]}
    labels={{ title: 'Circuitos', singular: 'circuito', plural: 'circuitos', all: 'Todos', active: 'Vigentes', inactive: 'Inactivos',
      activeState: 'Vigente', inactiveState: 'Inactivo', empty: 'No hay circuitos que coincidan', search: 'Buscar por enlace, CID, responsable, dirección, switch o Node ID' }} />;
}
