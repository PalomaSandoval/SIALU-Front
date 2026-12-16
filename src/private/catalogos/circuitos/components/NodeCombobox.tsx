import { useEffect, useId, useRef, useState } from 'react';
import type { OrionNode } from '../types.ts';

export interface NodeOption extends OrionNode { detail?: string }
interface Props {
  label: string; options: NodeOption[]; value: number | null; loading: boolean; error: string;
  /** True until the area and group are chosen: the field keeps showing the selected node, if any. */
  disabled?: boolean;
  onChange: (nodeId: number | null) => void;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es-MX').trim();
export const nodeOptionLabel = (node: OrionNode) => `${node.nombre} · NodeID ${node.node_id}`;

/** Options matching the text by NodeID or name; an exact NodeID first, then names that start with the text. */
export function filterNodes(options: readonly NodeOption[], text: string): NodeOption[] {
  const term = normalize(text.replace(/^node\s*id\s*/i, ''));
  if (!term) return [...options];
  const rank = (node: NodeOption) => String(node.node_id) === term ? 0 : normalize(node.nombre).startsWith(term) || String(node.node_id).startsWith(term) ? 1 : 2;
  return options.filter(node => String(node.node_id).includes(term) || normalize(node.nombre).includes(term) || normalize(nodeOptionLabel(node)).includes(term))
    .sort((a, b) => rank(a) - rank(b));
}

/** The option the typed text names unambiguously (its NodeID, its name or its full label), if any. */
function exactMatch(options: readonly NodeOption[], text: string): NodeOption | undefined {
  const term = normalize(text.replace(/^node\s*id\s*/i, ''));
  if (!term) return undefined;
  const found = options.filter(node => String(node.node_id) === term || normalize(node.nombre) === term || normalize(nodeOptionLabel(node)) === term);
  return found.length === 1 ? found[0] : undefined;
}

/**
 * Editable combobox (ARIA 1.2, list autocomplete) that only accepts an option of the list: typing clears the
 * selection until an option is chosen, or the text names exactly one option when the field loses focus.
 */
export default function NodeCombobox({ label, options, value, loading, error, disabled = false, onChange }: Props) {
  const selected = options.find(node => node.node_id === value);
  const labelOf = () => selected ? nodeOptionLabel(selected) : value ? `Node ID ${value}` : '';
  const [text, setText] = useState(labelOf);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const listId = useId();
  const hintId = useId();

  // Show the label once the options arrive or when the value changes from outside.
  useEffect(() => { if (value !== null) setText(labelOf()); }, [value, selected?.nombre]); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = filterNodes(options, selected && text === nodeOptionLabel(selected) ? '' : text);
  const choose = (node: NodeOption) => { onChange(node.node_id); setText(nodeOptionLabel(node)); setOpen(false); };
  const commitText = () => {
    setOpen(false);
    if (selected && text === nodeOptionLabel(selected)) return;
    const match = exactMatch(options, text);
    if (match) choose(match);
  };
  const optionId = (index: number) => `${listId}-${index}`;
  const invalid = value !== null && !selected && !loading && !error;
  const hint = loading ? 'Cargando nodos de Orion…' : error || (invalid ? `El Node ID ${value} ya no está en Orion o no tiene nombre; elige otro nodo.`
    : disabled ? 'Elige primero el área y el grupo.'
    : text && value === null ? 'Elige un nodo de la lista.' : 'Escribe el Node ID o el nombre del nodo.');

  return <div className="oc-combobox" ref={root} onBlur={event => {
    if (!(event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget))) commitText();
  }}>
    <label htmlFor={inputId}>{label}</label>
    <input id={inputId} type="text" role="combobox" autoComplete="off" spellCheck={false} required disabled={disabled}
      aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-describedby={hintId}
      aria-invalid={(!!text && value === null) || invalid || undefined}
      aria-activedescendant={open && matches[active] ? optionId(active) : undefined}
      placeholder={loading ? 'Cargando…' : disabled ? 'Elige área y grupo' : 'NodeID o nombre del nodo'} value={text}
      onFocus={() => setActive(0)}
      onClick={() => setOpen(true)}
      onChange={event => { setText(event.target.value); setActive(0); setOpen(true); if (value !== null) onChange(null); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) setOpen(true); else setActive(index => Math.min(index + 1, matches.length - 1)); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
        else if (event.key === 'Enter' && open) { event.preventDefault(); if (matches[active]) choose(matches[active]); }
        else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
      }} />
    <ul id={listId} role="listbox" aria-label={label} className="oc-combobox-list" hidden={!open || disabled}>
      {matches.map((node, index) => <li key={node.node_id} id={optionId(index)} role="option" aria-selected={node.node_id === value}
        className={index === active ? 'active' : undefined}
        onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(node)}>
        <strong>{node.nombre}</strong><span>NodeID {node.node_id}{node.detail ? ` · ${node.detail}` : ''}</span>
      </li>)}
      {!matches.length && <li className="oc-combobox-empty" role="presentation">{loading ? 'Cargando…' : 'Ningún nodo de este grupo coincide.'}</li>}
    </ul>
    <small id={hintId} className={(error || invalid) ? 'oc-combobox-hint error' : 'oc-combobox-hint'}>{hint}</small>
  </div>;
}
