import { useEffect, useId, useRef } from 'react';
import type React from 'react';
import { X } from 'lucide-react';

interface Props {
  open: boolean; title: string; busy: boolean; error: string; children: React.ReactNode;
  onClose: () => void; onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => Promise<void>;
}
/** Native modal dialog (focus trap, Escape closes unless saving), styled like the firewall action forms. */
export default function EditDialog({ open, title, busy, error, children, onClose, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const errorId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return <><style>{styles}</style><dialog ref={dialog} className="oc-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    {open && <form onSubmit={onSubmit} aria-describedby={error ? errorId : undefined} noValidate>
      <header><h2 id={titleId}>{title}</h2>
        <button type="button" disabled={busy} aria-label="Cerrar formulario" onClick={onClose}><X size={18} aria-hidden="true" /></button></header>
      <fieldset disabled={busy}>
        {children}
        {error && <p id={errorId} className="oc-dialog-error" role="alert">{error}</p>}
      </fieldset>
      <footer><button className="oc-button" type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button className="oc-button primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></footer>
    </form>}
  </dialog></>;
}
const styles = `
.oc-dialog{width:520px;max-width:calc(100vw - 32px);max-height:85svh;padding:0;border:1px solid var(--palette-editorialControlBorder);border-radius:16px;background:var(--palette-white);color:var(--palette-editorialText);font-family:var(--font-body);font-size:13px}
.oc-dialog::backdrop{background:rgba(27,19,32,.32)}
.oc-dialog *{box-sizing:border-box}
.oc-dialog header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 24px;border-bottom:1px solid var(--palette-editorialBorder)}
.oc-dialog h2{margin:0;font-size:18px;font-weight:600}
.oc-dialog header button{display:grid;place-items:center;width:40px;height:40px;border:0;background:transparent;color:var(--palette-editorialMuted);border-radius:50%;cursor:pointer}
.oc-dialog fieldset{border:0;margin:0;padding:24px;min-width:0}
.oc-dialog label{display:block;margin-bottom:20px;color:var(--palette-editorialMuted);font-size:13px}
.oc-dialog input,.oc-dialog select{display:block;width:100%;margin-top:8px;padding:11px;border:1px solid var(--palette-editorialControlBorder);border-radius:8px;background:var(--palette-white);color:var(--palette-editorialText);font:inherit}
.oc-dialog input[readonly]{background:var(--palette-editorialSurface)}
.oc-dialog .oc-field-row{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}
.oc-combobox{position:relative;margin-bottom:20px}
.oc-dialog .oc-combobox label{margin-bottom:0}
.oc-dialog .oc-combobox input[aria-invalid=true]{border-color:var(--palette-errorText)}
.oc-combobox-list{position:absolute;z-index:2;left:0;right:0;top:calc(100% - 18px);max-height:240px;overflow:auto;margin:4px 0 0;padding:4px;list-style:none;border:1px solid var(--palette-editorialControlBorder);border-radius:8px;background:var(--palette-white);box-shadow:0 8px 24px rgba(27,19,32,.14)}
.oc-combobox-list[hidden]{display:none}
.oc-combobox-list li{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:6px;cursor:pointer}
.oc-combobox-list li span{color:var(--palette-editorialMuted);font-size:12px}
.oc-combobox-list li.active,.oc-combobox-list li[aria-selected=true]{background:var(--palette-editorialSurface)}
.oc-combobox-list li.oc-combobox-empty{cursor:default;color:var(--palette-editorialMuted)}
.oc-combobox-hint{display:block;margin-top:6px;color:var(--palette-editorialMuted);font-size:12px;line-height:1.5}
.oc-combobox-hint.error{color:var(--palette-errorText)}
.oc-dialog .oc-media-fields{margin:0 0 20px;padding:0;border:0}
.oc-dialog .oc-media-fields legend{margin-bottom:12px;padding:0;color:var(--palette-editorialMuted);font-size:13px}
.oc-medium{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) 40px;gap:0 12px;align-items:end;margin-bottom:12px;padding:12px;border:1px solid var(--palette-editorialBorder);border-radius:10px}
.oc-dialog .oc-medium label{margin-bottom:0}
.oc-dialog .oc-medium input[aria-invalid=true]{border-color:var(--palette-errorText)}
.oc-medium-remove{display:grid;place-items:center;width:40px;height:44px;border:0;border-radius:8px;background:transparent;color:var(--palette-editorialMuted);cursor:pointer}
.oc-medium-hint{grid-column:1/-1;margin:6px 0 0;color:var(--palette-editorialMuted);font-size:12px;line-height:1.5}
.oc-medium-hint.error{color:var(--palette-errorText)}
.oc-dialog .oc-hint{margin:0 0 16px;color:var(--palette-editorialMuted);font-size:12px;line-height:1.6}
.oc-dialog footer{display:flex;justify-content:flex-end;gap:10px;padding:16px 24px;border-top:1px solid var(--palette-editorialBorder)}
.oc-dialog-error{margin:0;color:var(--palette-errorText);font-size:13px;line-height:1.6}
.oc-dialog button:disabled{opacity:.5;cursor:default}
.oc-dialog button:focus-visible,.oc-dialog input:focus-visible,.oc-dialog select:focus-visible{outline:2px solid var(--palette-editorialMuted);outline-offset:3px}
.oc-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:10px 18px;border:1px solid var(--palette-editorialControlBorder);border-radius:9px;background:var(--palette-white);color:var(--palette-editorialText);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.oc-button.primary{border-color:var(--palette-editorialPrimary);background:var(--palette-editorialPrimary);color:var(--palette-white)}
.oc-button:hover:not(:disabled){filter:brightness(.95)}
@media(max-width:560px){.oc-dialog .oc-field-row{grid-template-columns:1fr}.oc-medium{grid-template-columns:minmax(0,1fr) 40px}.oc-medium label:nth-of-type(2){grid-column:1/-1;grid-row:2;margin-top:12px}}
`;
