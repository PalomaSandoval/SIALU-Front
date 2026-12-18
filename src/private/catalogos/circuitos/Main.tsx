import { Plus, X } from 'lucide-react';
import useOrionCircuits from './useOrionCircuits.ts';
import CircuitsList from './components/CircuitsList.tsx';
import ContactsSection from './components/ContactsSection.tsx';
import { CircuitForm, ContactForm } from './components/Forms.tsx';

export default function OrionCircuitsMain() {
  const page = useOrionCircuits();
  return <div className="oc-page"><style>{styles}</style>
    <header className="oc-heading"><div><h1>Circuitos Bestel</h1>
      <p>  </p></div></header>
    {page.notice && <div className={`oc-notice ${page.notice.tone}`} role={page.notice.tone === 'error' ? 'alert' : 'status'}>
      <span>{page.notice.text}</span><button type="button" aria-label="Cerrar aviso" onClick={() => page.setNotice(null)}><X size={17} aria-hidden="true" /></button></div>}
    <section className="oc-section" aria-labelledby="oc-circuits-title">
      <div className="oc-section-head"><div><h2 id="oc-circuits-title">Circuitos</h2>
        <p className="oc-section-text">Cada circuito se asocia a un nodo de Orion de cualquier área y grupo.</p></div>
        <button type="button" className="oc-button primary" disabled={page.busy || page.loading || !!page.loadError} onClick={page.addCircuit}>
          <Plus size={16} aria-hidden="true" />Agregar circuito</button></div>
      <CircuitsList items={page.catalog.circuitos} nodeNames={page.nodeNames} loading={page.loading} busy={page.busy} error={page.loadError} onRetry={page.retry}
        onEdit={page.editCircuit} onDeactivate={page.deactivateCircuit} onReactivate={page.reactivateCircuit} onDelete={page.deleteCircuit} />
    </section>
    {!page.loadError && <ContactsSection items={page.catalog.contactos} loading={page.loading} busy={page.busy} onAdd={page.addContact} onEdit={page.editContact} onDeactivate={page.deactivateContact} onReactivate={page.reactivateContact} />}
    <CircuitForm draft={page.circuit} providers={page.catalog.proveedores} circuits={page.catalog.circuitos} nodes={page.nodes} nodesLoading={page.nodesLoading} nodesError={page.nodesError} busy={page.busy} error={page.formError} onChange={page.setCircuit} onSave={page.saveCircuit} />
    <ContactForm draft={page.contact} providers={page.catalog.proveedores} contacts={page.catalog.contactos} rowErrors={page.contactRowErrors} busy={page.busy} error={page.formError} onChange={page.setContact} onSave={page.saveContact} />
  </div>;
}

const styles = `
.oc-page{--palette-primary:var(--palette-editorialPrimary);--palette-text:var(--palette-editorialText);--palette-muted:var(--palette-editorialMuted);--palette-legacyBorder:var(--palette-editorialControlBorder);--palette-noticeSurface:var(--palette-editorialTint);
  width:100%;padding:48px;font-family:var(--font-body);font-size:13px;color:var(--palette-text);background:var(--palette-editorialSurface)}
.private-content:has(> .oc-page){padding:0;background:var(--palette-editorialSurface)}
.oc-page *{box-sizing:border-box}
.oc-heading{margin-bottom:24px}
.private-content .oc-heading h1{font-size:24px;font-weight:600;line-height:1.3;letter-spacing:-.02em;margin:0 0 12px}
.oc-heading p{margin:0;max-width:720px;color:var(--palette-muted);line-height:1.7}
.oc-notice{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;line-height:1.7;color:var(--palette-primary)}
.oc-notice.error{color:var(--palette-errorText)}
.oc-notice button{display:grid;place-items:center;min-width:40px;min-height:40px;border:0;border-radius:50%;background:transparent;color:var(--palette-muted);cursor:pointer}
.oc-section{margin-bottom:48px}
.oc-section>h2{font-size:18px;font-weight:600;margin:0 0 8px}
.oc-section-text{margin:0 0 20px;max-width:720px;color:var(--palette-muted);line-height:1.7}
.oc-section-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px 24px}
.oc-page .catalog-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"name actions" "details details";gap:18px 24px;margin:16px 0;padding:22px 24px;border:1px solid var(--palette-editorialBorder);border-radius:14px;background:var(--palette-white)}
.oc-page .catalog-item-name{grid-area:name;min-width:0}
.oc-page .catalog-item-name h2{margin-bottom:4px;font-size:19px}
.oc-page .catalog-item-details{grid-area:details;width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px;margin:0;padding-top:16px;border-top:1px solid var(--palette-editorialBorder)}
.oc-page .catalog-item-details>div{min-width:0;padding:9px 0}
.oc-page .catalog-item-details>div:nth-child(-n+2){padding-top:0;padding-bottom:16px}
.oc-page .catalog-item-details>div:nth-child(3),.oc-page .catalog-item-details>div:nth-child(4){border-top:1px solid var(--palette-editorialBorder);padding-top:16px}
.oc-page .catalog-item-details>div:nth-child(5){grid-column:1/-1;border-top:1px solid var(--palette-editorialBorder);padding-top:16px}
.oc-page .catalog-item-details dt{margin-bottom:4px}
.oc-page .catalog-item-details dd{font-size:13px;line-height:1.6}
.oc-page .catalog-row-end{grid-area:actions;display:flex;align-items:center;justify-content:flex-end;width:auto;gap:12px}
.oc-ends{display:flex;flex-wrap:wrap;gap:4px 8px}
.oc-muted{color:var(--palette-muted);font-weight:400}
.oc-nodes,.oc-media,.oc-groups{list-style:none;margin:0;padding:0}
.oc-nodes li,.oc-media li{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;min-height:44px}
.oc-media li{min-height:32px}
.oc-nodes li+li{margin-top:4px}
.oc-nodes li.inactive,.oc-media li.inactive{color:var(--palette-muted)}
.oc-node-id{font-variant-numeric:tabular-nums}
.oc-page .oc-danger{color:var(--palette-errorText);border-color:var(--palette-errorBorder);background:var(--palette-errorSurface)}
.oc-badge{display:inline-flex;align-items:center;padding:2px 10px;border:1px solid var(--palette-editorialControlBorder);border-radius:999px;background:var(--palette-editorialBorder);color:var(--palette-muted);font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap}
.oc-provider h3{font-size:15px;font-weight:700;margin:24px 0 12px}
.oc-groups{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.oc-group{padding:16px;border:1px solid var(--palette-editorialBorder);border-radius:12px;background:var(--palette-white)}
.oc-group-head{display:flex;gap:12px;align-items:center;justify-content:space-between;min-height:40px;margin-bottom:8px}
.oc-group-head strong{font-size:14px;min-width:0;overflow-wrap:anywhere}
.oc-group-actions{display:inline-flex;align-items:center;flex:none;gap:8px}
.oc-group.inactive{color:var(--palette-muted)}
.oc-media li svg{flex:none;color:var(--palette-muted)}
.oc-media-value{min-width:0;overflow-wrap:anywhere;font-weight:600}
.oc-empty{padding:40px 0;text-align:center;color:var(--palette-muted);font-size:15px}
.oc-page button:focus-visible{outline:2px solid var(--palette-muted);outline-offset:3px}
.oc-page button:disabled{opacity:.5;cursor:default}
@media(max-width:800px){.oc-page{padding:28px 20px}.oc-page .catalog-row{grid-template-columns:minmax(0,1fr);grid-template-areas:"name" "actions" "details";padding:20px}.oc-page .catalog-row-end{justify-content:space-between;width:100%}.oc-page .catalog-item-name,.oc-page .catalog-item-details{width:100%}}
@media(max-width:600px){.oc-page .catalog-item-details{grid-template-columns:1fr}.oc-page .catalog-item-details>div:nth-child(2){border-top:1px solid var(--palette-editorialBorder);padding-top:16px}.oc-page .catalog-item-details>div:nth-child(3),.oc-page .catalog-item-details>div:nth-child(4){padding-top:16px}.oc-page .catalog-item-details>div:nth-child(5){grid-column:1}}
@media(max-width:520px){.oc-groups{grid-template-columns:1fr}}
`;
