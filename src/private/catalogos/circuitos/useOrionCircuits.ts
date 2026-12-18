import { useEffect, useState } from 'react';
import type React from 'react';
import { request } from '../../../services/api.ts';
import { useConfirmation } from '../../../components/confirmation/ConfirmationProvider.tsx';
import useEditConfirmation from '../../../components/confirmation/useEditConfirmation.ts';
import { circuitDeletionText, circuitLabel, contactErrors, contactPayloadMedia, contactTypes, newMedium, nodeOwners, removedMedia, storedMedium } from './types.ts';
import type { Circuit, CircuitCatalog, CircuitDraft, ContactDraft, ContactGroup, OrionNode } from './types.ts';

const BASE = '/catalogos/circuitos-bestel';
const empty: CircuitCatalog = { fuente_id: 0, proveedores: [], circuitos: [], contactos: [] };
export interface Notice { tone: 'success' | 'error'; text: string }

export default function useOrionCircuits() {
  const confirm = useConfirmation();
  const confirmEdit = useEditConfirmation();
  const [catalog, setCatalog] = useState<CircuitCatalog>(empty);
  const [nodeNames, setNodeNames] = useState<Record<number, string>>({});
  const [nodes, setNodes] = useState<OrionNode[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [nodesError, setNodesError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [formError, setFormError] = useState('');
  const [contactRowErrors, setContactRowErrors] = useState<Record<string, string>>({});
  const [circuit, setCircuit] = useState<CircuitDraft | null>(null);
  const [contact, setContact] = useState<ContactDraft | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setLoadError('');
    request<{ data: CircuitCatalog }>(BASE, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setCatalog(result.data); })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'No se pudieron cargar los circuitos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    request<{ data: { node_id: number; nombre: string }[] }>('/monitoreo/disponibilidad/nodos/orion', { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setNodeNames(Object.fromEntries(result.data.map(node => [node.node_id, node.nombre])));
      })
      .catch(() => { if (!controller.signal.aborted) setNodeNames({}); });
    return () => controller.abort();
  }, [revision]);

  // Nodes a circuit may be linked to: every Orion node with a name, of any area and group (the API checks the node on save).
  useEffect(() => {
    const controller = new AbortController();
    setNodesLoading(true); setNodesError('');
    request<{ data: OrionNode[] }>(`${BASE}/nodos`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setNodes(result.data); })
      .catch(error => { if (!controller.signal.aborted) { setNodes([]); setNodesError(error instanceof Error ? error.message : 'No se pudieron cargar los nodos de Orion.'); } })
      .finally(() => { if (!controller.signal.aborted) setNodesLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const reload = () => setRevision(value => value + 1);

  /** Sends one write, then always refreshes the list (the server is the source of truth) and shows the outcome. */
  async function send(path: string, method: 'PUT' | 'POST' | 'DELETE', body: unknown, fallback: string, inForm: boolean): Promise<boolean> {
    setBusy(true); setFormError(''); setNotice(null);
    try {
      const result = await request<{ message: string }>(`${BASE}${path}`, { method, body });
      setNotice({ tone: 'success', text: result.message });
      return true;
    } catch (error) {
      const text = error instanceof Error ? error.message : fallback;
      if (inForm) setFormError(text); else setNotice({ tone: 'error', text });
      return false;
    } finally {
      setBusy(false);
      reload();
    }
  }

  async function saveCircuit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!circuit || busy) return;
    const capacity = Number(circuit.capacidad_mbps);
    if (!circuit.proveedor_id) { setFormError('Selecciona el proveedor.'); return; }
    if (!circuit.cid.trim() || !circuit.enlace.trim()) { setFormError('Completa CID y Enlace.'); return; }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 32767) { setFormError('La capacidad debe ser un entero entre 1 y 32767 Mbps.'); return; }
    const node = nodes.find(item => item.node_id === circuit.node_id);
    if (!node) { setFormError('Selecciona el área, el grupo y un nodo de Orion de la lista.'); return; }
    const owner = nodeOwners(catalog.circuitos, circuit.id ?? undefined).get(node.node_id);
    if (owner) { setFormError(`El Node ID ${node.node_id} (${node.nombre}) ya pertenece al circuito vigente ${circuitLabel(owner)}. Cambia primero el nodo de ese circuito o desactívalo.`); return; }
    const body = { proveedor_id: circuit.proveedor_id, cid: circuit.cid.trim(), enlace: circuit.enlace.trim(),
      nombre_responsable: circuit.nombre_responsable.trim() || null, direccion: circuit.direccion.trim() || null,
      capacidad_mbps: capacity, node_id: node.node_id };
    let ok: boolean;
    if (circuit.id === null) {
      ok = await send('', 'POST', body, 'No se pudo agregar el circuito.', true);
    } else {
      if (!await confirmEdit(`CID ${body.cid}`)) return;
      ok = await send(`/${circuit.id}`, 'PUT', body, 'No se pudo actualizar el circuito.', true);
    }
    if (ok) setCircuit(null);
  }

  async function saveContact(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contact || busy) return;
    const { summary, rows } = contactErrors(contact);
    setContactRowErrors(rows);
    if (summary) { setFormError(summary); return; }
    const body = { nombre: contact.nombre.trim(), medios: contactPayloadMedia(contact) };
    let ok: boolean;
    if (contact.id === null) {
      ok = await send('/contactos', 'POST', { ...body, proveedor_id: contact.proveedor_id }, 'No se pudo agregar el contacto.', true);
    } else {
      const removed = removedMedia(contact);
      if (!await confirmEdit(body.nombre, removed.length ? `Se guardarán los cambios del contacto «${body.nombre}» y se desactivará${removed.length === 1 ? '' : 'n'} `
        + `${removed.map(item => `${contactTypes[item.tipo].toLowerCase()} ${item.valor}`).join(', ')}. ¿Continuar?` : undefined)) return;
      ok = await send(`/contactos/${contact.id}`, 'PUT', body, 'No se pudo actualizar el contacto.', true);
    }
    if (ok) setContact(null);
  }

  async function deactivateCircuit(item: Circuit) {
    if (busy || !item.vigente) return;
    const nodes = item.nodos.filter(link => link.vigente).map(link => link.node_id);
    const accepted = await confirm({
      title: '¿Desactivar circuito?', tone: 'danger', confirmLabel: 'Desactivar circuito', cancelLabel: 'Cancelar',
      description: `El circuito ${circuitLabel(item)} de ${item.proveedor} quedará inactivo: dejará de aparecer en la lista principal y su ficha en Incidentes de Orion`
        + `${nodes.length ? ` para ${nodes.length === 1 ? 'el Node ID' : 'los Node ID'} ${nodes.join(', ')}` : ''}. `
        + `Sus datos, asociaciones y los contactos de ${item.proveedor} se conservan, y podrás encontrarlo en «Inactivos» para eliminarlo después. `
        + 'Los demás circuitos no cambian. Podrás reactivarlo desde «Inactivos».',
    });
    if (accepted) await send(`/${item.id}/desactivar`, 'POST', undefined, 'No se pudo desactivar el circuito.', false);
  }

  async function deleteCircuit(item: Circuit) {
    if (busy) return;
    const accepted = await confirm({
      title: '¿Eliminar circuito permanentemente?', tone: 'danger', confirmLabel: 'Eliminar permanentemente', cancelLabel: 'Cancelar',
      description: circuitDeletionText(item),
    });
    if (accepted) await send(`/${item.id}`, 'DELETE', undefined, 'No se pudo eliminar el circuito.', false);
  }

  async function reactivateCircuit(item: Circuit) {
    if (busy || item.vigente) return;
    const nodeIds = item.nodos.filter(link => link.vigente).map(link => link.node_id);
    const accepted = await confirm({
      title: '¿Reactivar circuito?', confirmLabel: 'Reactivar circuito', cancelLabel: 'Cancelar',
      description: `El circuito ${circuitLabel(item)} de ${item.proveedor} volverá a la lista de vigentes con ${nodeIds.length === 1 ? 'el Node ID' : 'los Node ID'} ${nodeIds.join(', ')}. `
        + 'Su ficha volverá a estar disponible en Incidentes de Orion.',
    });
    if (accepted) await send(`/${item.id}/reactivar`, 'POST', undefined, 'No se pudo reactivar el circuito.', false);
  }

  async function deactivateContact(group: ContactGroup) {
    const media = group.medios.filter(item => item.vigente);
    if (busy || !media.length) return;
    const name = group.nombre || 'contacto sin nombre';
    const accepted = await confirm({
      title: '¿Desactivar contacto?', tone: 'danger', confirmLabel: 'Desactivar contacto', cancelLabel: 'Cancelar',
      description: `El contacto ${name} de ${group.proveedor} quedará inactivo junto con ${media.length === 1 ? 'su medio' : `sus ${media.length} medios`}: `
        + `${media.map(item => `${contactTypes[item.tipo].toLowerCase()} ${item.valor}`).join(', ')}. `
        + 'Dejará de mostrarse en Incidentes de Orion. Podrás reactivarlo después desde esta lista; los demás contactos y el proveedor no cambian.',
    });
    if (accepted) await send(`/contactos/${media[0].id}/desactivar`, 'POST', undefined, 'No se pudo desactivar el contacto.', false);
  }

  async function reactivateContact(group: ContactGroup) {
    const media = group.medios.filter(item => !item.vigente);
    if (busy || group.vigente || !media.length) return;
    const name = group.nombre || 'contacto sin nombre';
    const accepted = await confirm({
      title: '¿Reactivar contacto?', confirmLabel: 'Reactivar contacto', cancelLabel: 'Cancelar',
      description: `El contacto ${name} de ${group.proveedor} volverá a estar activo con ${media.length === 1 ? 'su medio' : `sus ${media.length} medios`}: `
        + `${media.map(item => `${contactTypes[item.tipo].toLowerCase()} ${item.valor}`).join(', ')}. `
        + 'Volverá a mostrarse en Incidentes de Orion; los demás contactos y el proveedor no cambian.',
    });
    if (accepted) await send(`/contactos/${media[0].id}/reactivar`, 'POST', undefined, 'No se pudo reactivar el contacto.', false);
  }

  return {
    catalog, nodeNames, nodes, nodesLoading, nodesError, loading, loadError, busy, notice, setNotice, formError, retry: reload,
    circuit, setCircuit, contact, setContact, contactRowErrors,
    saveCircuit, saveContact, deactivateCircuit, reactivateCircuit, deleteCircuit, deactivateContact, reactivateContact,
    addCircuit: () => {
      const active = catalog.proveedores.filter(provider => provider.vigente);
      setFormError('');
      setCircuit({ id: null, proveedor_id: active.length === 1 ? active[0].id : null, cid: '', enlace: '', nombre_responsable: '', direccion: '', capacidad_mbps: '', area: null, grupo: null, node_id: null });
    },
    editCircuit: (item: Circuit) => {
      // One active NodeID is preselected (the form shows its area and group); with none or several, an explicit choice replaces them on save.
      const active = item.nodos.filter(link => link.vigente);
      setFormError(''); setCircuit({ id: item.id, proveedor_id: item.proveedor_id, cid: item.cid, enlace: item.enlace,
        nombre_responsable: item.nombre_responsable ?? '', direccion: item.direccion ?? '',
        capacidad_mbps: String(item.capacidad_mbps), area: null, grupo: null, node_id: active.length === 1 ? active[0].node_id : null });
    },
    addContact: () => {
      const active = catalog.proveedores.filter(provider => provider.vigente);
      setFormError(''); setContactRowErrors({});
      setContact({ id: null, proveedor_id: active.length === 1 ? active[0].id : null, nombre: '', medios: [newMedium('TELEFONO'), newMedium('CORREO')], stored: [] });
    },
    editContact: (group: ContactGroup) => {
      const media = group.medios.filter(item => item.vigente);
      if (!media.length) return;
      setFormError(''); setContactRowErrors({});
      setContact({ id: media[0].id, proveedor_id: group.proveedor_id, nombre: group.nombre, medios: media.map(storedMedium), stored: media });
    },
  };
}
