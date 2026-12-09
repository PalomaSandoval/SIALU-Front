import { useId, useState } from 'react';
import { Mail, Pencil, Phone, Plus, Power } from 'lucide-react';
import CatalogFilters from '../../../../components/catalogos/CatalogFilters.tsx';
import type { CatalogLabels, CatalogStatus } from '../../../../components/catalogos/types.ts';
import { contactTypes, groupContacts, visibleMedia } from '../types.ts';
import type { Contact, ContactGroup } from '../types.ts';

const labels: CatalogLabels = { title: 'Contactos del proveedor', singular: 'contacto', plural: 'contactos', all: 'Todos', active: 'Vigentes',
  inactive: 'Inactivos', activeState: 'Vigente', inactiveState: 'Inactivo', empty: 'No hay contactos que coincidan', search: 'Buscar por nombre, teléfono o correo' };

interface Props {
  items: Contact[]; loading: boolean; busy: boolean;
  onAdd: () => void; onEdit: (group: ContactGroup) => void; onDeactivate: (group: ContactGroup) => Promise<void>;
  onReactivate: (group: ContactGroup) => Promise<void>;
}
/** One card per contact (provider + name); status changes act on the whole contact. */
export default function ContactsSection({ items, loading, busy, onAdd, onEdit, onDeactivate, onReactivate }: Props) {
  const id = useId();
  const [status, setStatus] = useState<CatalogStatus>('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase('es-MX');
  const providers = groupContacts(items).map(provider => ({ ...provider,
    grupos: provider.grupos.filter(group => `${group.nombre} ${group.proveedor} ${visibleMedia(group).map(item => `${item.valor} ${contactTypes[item.tipo]}`).join(' ')}`
      .toLocaleLowerCase('es-MX').includes(query)) }));
  const searched = providers.flatMap(provider => provider.grupos);
  const active = searched.filter(group => group.vigente).length;
  const visible = providers.map(provider => ({ ...provider, grupos: provider.grupos.filter(group => status === 'all' || group.vigente === (status === 'active')) }))
    .filter(provider => provider.grupos.length);

  return <section className="oc-section" aria-labelledby={`${id}-title`} aria-busy={loading}>
    <div className="oc-section-head"><div><h2 id={`${id}-title`}>Contactos del Proveedor</h2>
      <p className="oc-section-text">Teléfonos y correos agrupados por contacto.</p></div>
      <button type="button" className="oc-button primary" disabled={busy || loading} onClick={onAdd}><Plus size={16} aria-hidden="true" />Agregar contacto</button></div>
    <div className="catalog-list"><CatalogFilters status={status} search={search} loading={loading} showStatus labels={labels}
      counts={{ all: searched.length, active, inactive: searched.length - active }} onStatus={setStatus} onSearch={setSearch} /></div>
    {loading ? <p className="oc-muted" role="status">Cargando contactos…</p>
      : !visible.length ? <p className="oc-empty">{labels.empty}</p>
      : visible.map(provider => <div key={provider.proveedor_id} className="oc-provider">
        <h3>{provider.proveedor}</h3>
        <ol className="oc-groups">{provider.grupos.map(group => {
          const name = group.nombre || 'contacto sin nombre';
          return <li key={group.key} className={group.vigente ? 'oc-group' : 'oc-group inactive'}>
            <div className="oc-group-head"><strong>{group.nombre || 'Sin nombre'}</strong>
              {group.vigente
                ? <span className="oc-group-actions">
                  <button type="button" className="catalog-icon-button" disabled={busy} onClick={() => onEdit(group)}
                    aria-label={`Editar contacto ${name}`} title="Editar contacto"><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="catalog-icon-button oc-danger" disabled={busy} onClick={() => { void onDeactivate(group); }}
                    aria-label={`Desactivar contacto ${name}`} title="Desactivar contacto"><Power size={16} aria-hidden="true" /></button>
                </span>
                : <span className="oc-group-actions"><span className="oc-badge">Inactivo</span>
                  <button type="button" className="catalog-icon-button" disabled={busy} onClick={() => { void onReactivate(group); }}
                    aria-label={`Reactivar contacto ${name}`} title="Reactivar contacto"><Power size={16} aria-hidden="true" /></button>
                </span>}</div>
            <ul className="oc-media">{visibleMedia(group).map(item => <li key={item.id}>
              {item.tipo === 'CORREO' ? <Mail size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
              <span className="oc-media-value"><span className="catalog-sr-only">{contactTypes[item.tipo]}: </span>{item.valor}</span>
            </li>)}</ul>
          </li>;
        })}</ol>
      </div>)}
  </section>;
}
