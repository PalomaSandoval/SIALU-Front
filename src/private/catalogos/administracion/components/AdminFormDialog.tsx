import type { Dispatch, RefObject, SetStateAction, SubmitEvent } from 'react';
import type { Field, Row } from '../api.ts';

export interface Option { id: number; nombre: string; vigente: boolean }

/** Modal form to add (usuarios) or edit a record of the administration catalogs. */
export default function AdminFormDialog({ dialog, draft, setDraft, busy, formError, definition, options, submit }: {
  dialog: RefObject<HTMLDialogElement | null>; draft: Row | null; setDraft: Dispatch<SetStateAction<Row | null>>; busy: boolean; formError: string;
  definition: { title: string; fields: Field[] }; options: Record<string, Option[]>; submit: (event: SubmitEvent<HTMLFormElement>) => void;
}) {
  return <dialog ref={dialog} onCancel={e => { if (busy) e.preventDefault(); else setDraft(null); }} aria-labelledby="admin-form-title">
      {draft && <form onSubmit={submit}><h2 id="admin-form-title">{draft.id ? 'Editar registro' : 'Agregar registro'}</h2><fieldset disabled={busy}>
        {definition.fields.filter(field => !(draft.id && field.fixedOnEdit)).map(field => { const fixed = !!draft.id && !!field.fixedOnEdit; return <label key={field.key}>{field.label}{!field.optional && !fixed && ' *'}
          {field.options ? <select required={!field.optional} value={String(draft[field.key] ?? '')} onChange={e => setDraft({ ...draft, [field.key]: e.target.value })}>
            <option value="">Selecciona</option>{(options[field.options] ?? []).filter(o => o.vigente || o.id === Number(draft[field.key])).map(o => <option key={o.id} value={o.id}>{o.nombre}{!o.vigente && ' (inactivo)'}</option>)}
          </select> : <input required={!field.optional} type={field.type ?? 'text'} min={field.type === 'number' ? 1 : undefined} max={field.type === 'number' ? 2147483647 : undefined} maxLength={field.max} readOnly={fixed} aria-readonly={fixed || undefined} value={String(draft[field.key] ?? '')} onChange={e => setDraft({ ...draft, [field.key]: e.target.value })} />}
          {field.hint && <small>{field.hint}</small>}
        </label>; })}
      </fieldset>{formError && <p role="alert">{formError}</p>}<footer><button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancelar</button><button disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></footer></form>}
    </dialog>;
}
