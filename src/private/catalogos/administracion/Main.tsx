import { useEffect, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import CatalogList from '../../../components/catalogos/CatalogList.tsx';
import { useConfirmation } from '../../../components/confirmation/ConfirmationProvider.tsx';
import { definitions, list, save, toggle } from './api.ts';
import type { AdminKind, Row } from './api.ts';
import AdminFormDialog from './components/AdminFormDialog.tsx';
import type { Option } from './components/AdminFormDialog.tsx';
import './administracion.css';

export default function AdministrationMain({ kind }: { kind: AdminKind }) {
  const [items, setItems] = useState<Row[]>([]);
  const [options, setOptions] = useState<Record<string, Option[]>>({});
  const [draft, setDraft] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirm = useConfirmation();
  const definition = definitions[kind];
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    const needs = new Set(definition.fields.map(f => f.options));
    Promise.all([
      list(kind, controller.signal),
      needs.has('roles') ? list('tipos-usuarios', controller.signal) : Promise.resolve([]),
      needs.has('permisos') ? list('permisos', controller.signal) : Promise.resolve([]),
    ]).then(([rows, roles, permissions]) => {
      if (controller.signal.aborted) return;
      setItems(rows); setOptions({ roles: roles.map(r => ({ id: r.id, nombre: String(r.nombre_visible), vigente: r.vigente })),
        permisos: permissions.map(r => ({ id: r.id, nombre: String(r.clave), vigente: r.vigente })) });
    }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo cargar.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, definition, revision]);
  const open = draft !== null;
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close(); }, [open]);
  function edit(row?: Row) {
    if (!row && kind !== 'usuarios') return;
    setFormError('');
    setDraft(row ? { ...row } : { ...Object.fromEntries(definition.fields.map(f => [f.key, ''])), id: 0, vigente: true });
  }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draft || busy) return;
    if (draft.id && !await confirm({ title: '¿Guardar cambios?', description: 'Se actualizará la configuración seleccionada.', confirmLabel: 'Guardar' })) return;
    setBusy(true); setFormError('');
    try { await save(kind, draft); setDraft(null); setNotice('Registro guardado.'); setRevision(r => r + 1); }
    catch(e) { setFormError(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setBusy(false); }
  }
  async function changeState(row: Row) {
    if (busy || !await confirm({ title: row.vigente ? '¿Desactivar registro?' : '¿Activar registro?', description: 'Este cambio puede afectar los accesos del sistema.', confirmLabel: 'Confirmar', tone: row.vigente ? 'danger' : 'default' })) return;
    setBusy(true); setError('');
    try { await toggle(kind, row); setRevision(r => r + 1); setNotice('Estado actualizado.'); }
    catch(e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar.'); }
    finally { setBusy(false); }
  }
  // Nombre visible del rol de una asignación; si el catálogo de roles no lo trae, la clave técnica que devuelve la API.
  const roleName = (r: Row) => options.roles?.find(o => o.id === Number(r.id_tipo_usuario))?.nombre || String(r.rol ?? '');
  const title = (r: Row) => {
    if (kind === 'tipos-usuarios-permisos') {
      return `${roleName(r)} · ${String(r.permiso ?? '')}`;
    }
    return String(kind === 'usuarios' ? r.uid : kind === 'permisos' ? r.clave : kind === 'tipos-usuarios' ? r.nombre_visible : r.descripcion);
  };
  const subtitle = (r: Row) => kind === 'usuarios'
    ? [r.nombre, r.primer_apellido, r.segundo_apellido].filter(value => typeof value === 'string' && value.trim()).join(' ')
    : kind === 'tipos-usuarios-permisos' || kind === 'tipos-usuarios' ? '' : String(r.descripcion ?? '');
  return <section className={`administration-page administration-page--catalog-styled${kind === 'tipos-usuarios-permisos' ? ' administration-page--role-permissions' : ''}`}><header><h1>{definition.title}</h1>{kind === 'usuarios' && <button disabled={loading || busy || !!error} onClick={() => edit()}>Agregar registro</button>}</header>
    {notice && <p role="status">{notice}</p>}
    <CatalogList items={items} loading={loading} busy={busy} error={error} onRetry={() => setRevision(r => r + 1)} getKey={r => r.id} getTitle={title}
      getSubtitle={subtitle} getSearchText={kind === 'tipos-usuarios-permisos' ? r => `${roleName(r)} ${r.rol} ${r.permiso} ${r.descripcion_permiso}` : kind === 'tipos-usuarios' ? r => `${r.nombre_visible} ${r.descripcion}` : undefined}
      details={kind === 'tipos-usuarios-permisos' ? [
        { key: 'rol', label: 'Rol', value: r => roleName(r) },
        { key: 'permiso', label: 'Permiso', value: r => String(r.permiso ?? '') },
      ] : kind === 'usuarios' ? [
        { key: 'rol', label: 'Rol', value: r => typeof r.rol === 'string' && r.rol.trim() ? r.rol : 'Sin rol asignado' },
      ] : []}
      isActive={r => r.vigente} onEdit={edit} onToggle={changeState} />
    <AdminFormDialog dialog={dialog} draft={draft} setDraft={setDraft} busy={busy} formError={formError} definition={definition} options={options} submit={submit} />
  </section>;
}
