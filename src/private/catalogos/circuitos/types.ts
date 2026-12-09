export type ContactType = 'TELEFONO' | 'CORREO';
export interface CircuitNode { id: number; circuito_id: number; node_id: number; vigente: boolean }
export interface Circuit {
  id: number; proveedor_id: number; proveedor: string; proveedor_vigente: boolean;
  cid: string; switch: string; enlace: string; capacidad_mbps: number; vigente: boolean; nodos: CircuitNode[];
}
export interface Provider { id: number; nombre: string; vigente: boolean }
/** One phone number or e-mail: each is its own row in catdContactosProveedor. */
export interface Contact {
  id: number; proveedor_id: number; proveedor: string; nombre: string;
  tipo: ContactType; valor: string; vigente: boolean;
}
export interface CircuitCatalog { fuente_id: number; proveedores: Provider[]; circuitos: Circuit[]; contactos: Contact[] }

/** Orion node a circuit may be linked to (area CERT, group WAN), from GET /catalogos/circuitos-bestel/nodos. */
export interface OrionNode { node_id: number; nombre: string }
export interface CircuitDraft { id: number; proveedor_id: number; cid: string; enlace: string; capacidad_mbps: string; node_id: number | null }
/** One phone or e-mail inside the contact form. `original` is the stored type and value (null for a new one). */
export interface MediumDraft { key: string; id: number | null; tipo: ContactType; valor: string; original: { tipo: ContactType; valor: string } | null }
/**
 * The whole contact (provider + name with all its phones and e-mails), for adding (id null) or editing. When editing,
 * `id` is one of its media: the API finds the rest by provider and name.
 */
export interface ContactDraft { id: number | null; proveedor_id: number | null; nombre: string; medios: MediumDraft[]; stored: Contact[] }

/** Stored media the user removed from the form: saving deactivates them. */
export function removedMedia(draft: ContactDraft): Contact[] {
  return draft.stored.filter(item => !draft.medios.some(medium => medium.id === item.id));
}

export const contactTypes: Record<ContactType, string> = { TELEFONO: 'Teléfono', CORREO: 'Correo electrónico' };

export const PHONE_MIN = 7;
export const PHONE_MAX = 15;
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

let nextKey = 0;
export function newMedium(tipo: ContactType): MediumDraft {
  return { key: `nuevo-${++nextKey}`, id: null, tipo, valor: '', original: null };
}
export function storedMedium(item: Contact): MediumDraft {
  return { key: `medio-${item.id}`, id: item.id, tipo: item.tipo, valor: item.valor, original: { tipo: item.tipo, valor: item.valor } };
}

/** Keeps only digits, as the phone field accepts nothing else. */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, PHONE_MAX);
}

/** Value to show when the type changes: the stored one when going back to it, otherwise empty. */
export function valueForType(medium: MediumDraft, tipo: ContactType): string {
  return medium.original?.tipo === tipo ? medium.original.valor : '';
}

/** True for a stored phone that is kept unchanged, whatever its format. */
export function isLegacyPhone(medium: MediumDraft): boolean {
  return medium.tipo === 'TELEFONO' && medium.original?.tipo === 'TELEFONO' && medium.valor.trim() === medium.original.valor;
}

/** A new row left blank is ignored on save, so the form can offer an empty phone and e-mail without forcing both. */
export function isBlankNew(medium: MediumDraft): boolean {
  return medium.id === null && !medium.valor.trim();
}

/** Client-side check of one value; the API repeats it. Empty string when valid. */
export function mediumError(medium: MediumDraft): string {
  const value = medium.valor.trim();
  if (!value) return medium.tipo === 'CORREO' ? 'Escribe el correo electrónico.' : 'Escribe el teléfono.';
  if (medium.tipo === 'CORREO') return EMAIL.test(value) ? '' : 'Escribe un correo electrónico válido, por ejemplo nombre@dominio.com.';
  if (isLegacyPhone(medium)) return '';
  return new RegExp(`^[0-9]{${PHONE_MIN},${PHONE_MAX}}$`).test(value) ? '' : `El teléfono solo admite números: de ${PHONE_MIN} a ${PHONE_MAX} dígitos.`;
}

/** Errors by row key, plus a summary for the whole form (empty when the contact can be saved). */
export function contactErrors(draft: ContactDraft): { summary: string; rows: Record<string, string> } {
  const rows: Record<string, string> = {};
  if (draft.id === null && !draft.proveedor_id) return { summary: 'Selecciona el proveedor.', rows };
  if (!draft.nombre.trim()) return { summary: 'Escribe el nombre del contacto.', rows };
  const media = draft.medios.filter(medium => !isBlankNew(medium));
  if (!media.length) return { summary: 'Agrega al menos un teléfono o correo. Para quitar el contacto completo usa Desactivar.', rows };
  const seen = new Set<string>();
  for (const medium of media) {
    const error = mediumError(medium);
    const key = `${medium.tipo}|${medium.tipo === 'CORREO' ? medium.valor.trim().toLowerCase() : medium.valor.replace(/\D/g, '')}`;
    if (error) rows[medium.key] = error;
    else if (seen.has(key)) rows[medium.key] = 'Este valor está repetido en el contacto.';
    seen.add(key);
  }
  const count = Object.keys(rows).length;
  return { summary: count ? `Revisa ${count === 1 ? 'el valor marcado' : `los ${count} valores marcados`}.` : '', rows };
}

/** The media the API receives: blank new rows dropped, new phones as digits only, stored phones kept unchanged. */
export function contactPayloadMedia(draft: ContactDraft): { id?: number; tipo: ContactType; valor: string }[] {
  return draft.medios.filter(medium => !isBlankNew(medium)).map(medium => ({
    ...(medium.id === null ? {} : { id: medium.id }), tipo: medium.tipo,
    valor: medium.tipo === 'TELEFONO' && !isLegacyPhone(medium) ? medium.valor.replace(/\D/g, '') : medium.valor.trim(),
  }));
}

/** A contact as the page shows it: provider + name. Active while any of its media is active. */
export interface ContactGroup { key: string; proveedor_id: number; proveedor: string; nombre: string; vigente: boolean; medios: Contact[] }
export interface ProviderContacts { proveedor_id: number; proveedor: string; grupos: ContactGroup[] }

/** Media shown on a contact's card: the active ones, or all of them for an inactive contact. */
export function visibleMedia(group: ContactGroup): Contact[] {
  return group.vigente ? group.medios.filter(item => item.vigente) : group.medios;
}

/**
 * Groups contact rows by provider, then by contact name (case and outer spaces ignored), as the API does when it
 * edits or deactivates a contact. Groups keep the API order (its escalation order), so it is respected without being shown.
 */
export function groupContacts(contacts: readonly Contact[]): ProviderContacts[] {
  const providers = new Map<number, ProviderContacts>();
  for (const contact of contacts) {
    const provider = providers.get(contact.proveedor_id) ?? { proveedor_id: contact.proveedor_id, proveedor: contact.proveedor, grupos: [] };
    providers.set(contact.proveedor_id, provider);
    const nombre = contact.nombre.trim();
    const key = `${contact.proveedor_id}|${nombre.toLocaleLowerCase('es-MX')}`;
    let group = provider.grupos.find(item => item.key === key);
    if (!group) provider.grupos.push(group = { key, proveedor_id: contact.proveedor_id, proveedor: contact.proveedor, nombre, vigente: false, medios: [] });
    group.vigente ||= contact.vigente;
    group.medios.push(contact);
  }
  const result = [...providers.values()].sort((a, b) => a.proveedor.localeCompare(b.proveedor, 'es-MX'));
  // Phones before e-mails, then in registration order.
  for (const provider of result) for (const group of provider.grupos) group.medios.sort((a, b) => Number(a.tipo === 'CORREO') - Number(b.tipo === 'CORREO') || a.id - b.id);
  return result;
}

/** Text the circuit search matches: CID, link name, provider and every NodeID. */
export function circuitSearchText(circuit: Circuit): string {
  return [circuit.cid, circuit.enlace, circuit.proveedor, ...circuit.nodos.map(node => `NodeID ${node.node_id}`)].join(' ');
}

/** Switch names shown in the UI are resolved from Orion by NodeID. */
export function switchLabel(nodeId: number, names: Readonly<Record<number, string>>): string {
  return names[nodeId]?.trim() || `Nombre no disponible (Node ID ${nodeId})`;
}

/** Active circuit (other than `circuitId`) that already uses each NodeID. */
export function nodeOwners(circuits: readonly Circuit[], circuitId: number | undefined): Map<number, Circuit> {
  const owners = new Map<number, Circuit>();
  for (const item of circuits) {
    if (!item.vigente || item.id === circuitId) continue;
    for (const link of item.nodos) if (link.vigente) owners.set(link.node_id, item);
  }
  return owners;
}

export function circuitLabel(circuit: Pick<Circuit, 'cid' | 'enlace'>): string {
  return `CID ${circuit.cid} (Enlace ${circuit.enlace})`;
}
