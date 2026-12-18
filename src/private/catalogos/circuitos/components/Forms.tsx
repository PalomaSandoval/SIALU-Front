import { useId } from 'react';
import type React from 'react';
import EditDialog from './EditDialog.tsx';
import NodeCombobox from './NodeCombobox.tsx';
import { Plus, X } from 'lucide-react';
import { PHONE_MAX, PHONE_MIN, areaOptions, circuitPlace, contactTypes, groupOptions, isLegacyPhone, newMedium, nodeOwners, nodesIn, phoneDigits, valueForType, withArea, withGroup } from '../types.ts';
import type { Circuit, CircuitDraft, Contact, ContactDraft, ContactType, MediumDraft, OrionNode, Provider } from '../types.ts';

type Submit = (event: React.SubmitEvent<HTMLFormElement>) => Promise<void>;
interface Common { busy: boolean; error: string; onSave: Submit }

/**
 * Adds (draft.id null) or edits a circuit. The Orion node is chosen area → group → node, from every area and group;
 * the switch is that node's name in Orion (read only: the API saves it from Orion).
 */
export function CircuitForm({ draft, providers, circuits, nodes, nodesLoading, nodesError, busy, error, onChange, onSave }: Common & {
  draft: CircuitDraft | null; providers: Provider[]; circuits: Circuit[];
  nodes: OrionNode[]; nodesLoading: boolean; nodesError: string;
  onChange: React.Dispatch<React.SetStateAction<CircuitDraft | null>>;
}) {
  const creating = draft?.id === null;
  const options = providers.filter(provider => provider.vigente || (!creating && provider.id === draft?.proveedor_id));
  const owners = nodeOwners(circuits, draft?.id ?? undefined);
  const { area, grupo, node: selected } = draft ? circuitPlace(draft, nodes) : { area: null, grupo: null, node: undefined };
  const areas = areaOptions(nodes);
  const groups = groupOptions(nodes, area);
  const nodeOptions = nodesIn(nodes, area, grupo)
    .map(node => ({ ...node, detail: owners.has(node.node_id) ? `en uso por CID ${owners.get(node.node_id)!.cid}` : undefined }));
  const waiting = nodesLoading ? 'Cargando…' : nodesError ? 'Nodos no disponibles' : '';
  return <EditDialog open={!!draft} title={creating ? 'Agregar circuito' : 'Editar circuito'} busy={busy} error={error} onClose={() => onChange(null)} onSubmit={onSave}>
    {draft && <>
      <label>Proveedor{creating ? ' *' : ''}<select required value={draft.proveedor_id ?? ''} onChange={event => onChange({ ...draft, proveedor_id: Number(event.target.value) || null })}>
        {creating && <option value="" disabled>Selecciona un proveedor</option>}
        {options.map(provider => <option key={provider.id} value={provider.id} disabled={!provider.vigente}>{provider.nombre}{provider.vigente ? '' : ' (inactivo)'}</option>)}
      </select></label>
      <label>Circuit ID (CID) *<input autoFocus required maxLength={30} autoComplete="off" spellCheck={false} value={draft.cid} onChange={event => onChange({ ...draft, cid: event.target.value })} /></label>
      <label>Enlace *<input required maxLength={150} value={draft.enlace} onChange={event => onChange({ ...draft, enlace: event.target.value })} /></label>
      <label>Nombre de responsable<input maxLength={150} value={draft.nombre_responsable} onChange={event => onChange({ ...draft, nombre_responsable: event.target.value })} /></label>
      <label>Dirección<input maxLength={200} value={draft.direccion} onChange={event => onChange({ ...draft, direccion: event.target.value })} /></label>
      <div className="oc-field-row">
        <label>Área de Orion *<select required disabled={!areas.length} value={area ?? ''}
          onChange={event => onChange(current => current && withArea(current, nodes, event.target.value))}>
          <option value="" disabled>{waiting || 'Selecciona un área'}</option>
          {areas.map(item => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
        </select></label>
        <label>Grupo de Orion *<select required disabled={!groups.length} value={grupo ?? ''}
          onChange={event => onChange(current => current && withGroup(current, nodes, event.target.value))}>
          <option value="" disabled>{waiting || (area === null ? 'Elige primero el área' : 'Selecciona un grupo')}</option>
          {groups.map(item => <option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}
        </select></label>
      </div>
      <NodeCombobox key={`${area}|${grupo}`} label="Nodo de Orion *" options={nodeOptions} value={draft.node_id} loading={nodesLoading} error={nodesError}
        disabled={area === null || grupo === null}
        onChange={nodeId => onChange(current => current && { ...current, area, grupo, node_id: nodeId })} />
      <label>Nombre del Switch (Orion)<input readOnly value={selected?.nombre ?? 'Elige un nodo de Orion'} /></label>
      <label>Capacidad (Mbps) *<input required type="number" inputMode="numeric" min={1} max={32767} step={1} value={draft.capacidad_mbps} onChange={event => onChange({ ...draft, capacidad_mbps: event.target.value })} /></label>
      <p className="oc-hint">{creating ? 'El circuito nuevo se muestra en la ficha de Incidentes de Orion de su nodo.' : 'Los cambios se muestran en la ficha del circuito en Incidentes de Orion.'}</p>
    </>}
  </EditDialog>;
}

export function ContactForm({ draft, providers, contacts, busy, error, rowErrors, onChange, onSave }: Common & {
  draft: ContactDraft | null; providers: Provider[]; contacts: Contact[]; rowErrors: Record<string, string>;
  onChange: React.Dispatch<React.SetStateAction<ContactDraft | null>>;
}) {
  const id = useId();
  const creating = draft?.id === null;
  const provider = providers.find(item => item.id === draft?.proveedor_id);
  // Names already registered for the provider (only when adding: typing one adds the media to that contact's card).
  const names = creating ? [...new Set(contacts.filter(item => item.vigente && item.proveedor_id === draft?.proveedor_id && item.nombre).map(item => item.nombre))] : [];
  const setMedium = (key: string, changes: Partial<MediumDraft>) =>
    onChange(current => current && { ...current, medios: current.medios.map(medium => medium.key === key ? { ...medium, ...changes } : medium) });
  return <EditDialog open={!!draft} title={creating ? 'Agregar contacto' : 'Editar contacto'} busy={busy} error={error} onClose={() => onChange(null)} onSubmit={onSave}>
    {draft && <>
      {creating
        ? <label>Proveedor *<select required value={draft.proveedor_id ?? ''} onChange={event => onChange({ ...draft, proveedor_id: Number(event.target.value) || null })}>
          <option value="" disabled>Selecciona un proveedor</option>
          {providers.filter(item => item.vigente).map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select></label>
        : <label>Proveedor<input readOnly value={provider?.nombre ?? ''} /></label>}
      <label>Nombre del contacto *<input autoFocus required maxLength={150} list={names.length ? `${id}-names` : undefined} autoComplete="off"
        value={draft.nombre} onChange={event => onChange({ ...draft, nombre: event.target.value })} /></label>
      {names.length > 0 && <datalist id={`${id}-names`}>{names.map(name => <option key={name} value={name} />)}</datalist>}
      <fieldset className="oc-media-fields"><legend>Teléfonos y correos</legend>
        {draft.medios.map((medium, index) => {
          const phone = medium.tipo === 'TELEFONO';
          const legacy = isLegacyPhone(medium) && !/^[0-9]+$/.test(medium.valor);
          const hintId = `${id}-hint-${medium.key}`;
          const rowError = rowErrors[medium.key];
          return <div key={medium.key} className="oc-medium" role="group" aria-label={`Medio ${index + 1}`}>
            <label>Tipo<select value={medium.tipo} onChange={event => {
              const tipo = event.target.value as ContactType;
              setMedium(medium.key, { tipo, valor: valueForType(medium, tipo) });
            }}>
              {Object.entries(contactTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Valor{phone
              ? <input key="TELEFONO" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={legacy ? 320 : PHONE_MAX} autoComplete="off"
                placeholder="Solo números" aria-describedby={hintId} aria-invalid={!!rowError} value={medium.valor}
                onChange={event => setMedium(medium.key, { valor: event.target.value === medium.original?.valor ? event.target.value : phoneDigits(event.target.value) })} />
              : <input key="CORREO" type="email" inputMode="email" maxLength={320} autoComplete="off" spellCheck={false}
                placeholder="nombre@dominio.com" aria-describedby={hintId} aria-invalid={!!rowError} value={medium.valor}
                onChange={event => setMedium(medium.key, { valor: event.target.value })} />}
            </label>
            <button type="button" className="oc-medium-remove" disabled={draft.medios.length === 1}
              onClick={() => onChange(current => current && { ...current, medios: current.medios.filter(item => item.key !== medium.key) })}
              aria-label={`Quitar ${contactTypes[medium.tipo].toLowerCase()}${medium.valor ? ` ${medium.valor}` : ''}`} title="Quitar"><X size={16} aria-hidden="true" /></button>
            <p id={hintId} className={rowError ? 'oc-medium-hint error' : 'oc-medium-hint'}>{rowError || (phone
              ? legacy ? '' : ``
              : '')}</p>
          </div>;
        })}
        <button type="button" className="oc-button" disabled={draft.medios.length >= 20}
          onClick={() => onChange(current => current && { ...current, medios: [...current.medios, newMedium('TELEFONO')] })}>
          <Plus size={16} aria-hidden="true" />Agregar teléfono o correo</button>
      </fieldset>
      {!creating && <p className="oc-hint"></p>}
      {creating && <p className="oc-hint">Las filas vacías no se guardan.</p>}
    </>}
  </EditDialog>;
}
