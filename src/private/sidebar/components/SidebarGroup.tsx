import { useEffect, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import type { MenuItem } from './MenuGroup.tsx';

/** Entry of the main navigation: a link, or a group that expands to its children (recursively). */
export default function SidebarGroup({ item, expanded, onExpand, onNavigate, depth = 0 }: {
  item: MenuItem; expanded: boolean; onExpand: () => void; onNavigate: () => void; depth?: number;
}) {
  const { pathname } = useLocation();
  const selected = item.children?.some(child => child.path === pathname || child.children?.some(grandchild => grandchild.path === pathname)) ?? false;
  const [open, setOpen] = useState(selected);
  const panelId = useId();
  const Icon = item.icon;

  useEffect(() => { if (selected) setOpen(true); }, [selected]);

  if (!item.children) return <NavLink to={item.path!} end onClick={onNavigate}
    className={({ isActive }) => `sidebar-nav-link${isActive ? ' is-active' : ''}${depth ? ' is-child' : ''}`}
    title={!expanded ? item.label : undefined}>
    {Icon && <Icon size={19} strokeWidth={1.8} aria-hidden="true" />}
    <span>{item.label}</span>
  </NavLink>;

  return <div className="sidebar-nav-group">
    <button type="button" className={`sidebar-nav-link sidebar-nav-trigger${open && expanded ? ' is-open' : ''}`}
      aria-expanded={expanded && open} aria-controls={panelId} title={!expanded ? item.label : undefined}
      onClick={() => { if (!expanded) { onExpand(); setOpen(true); } else setOpen(value => !value); }}>
      {Icon && <Icon size={19} strokeWidth={1.8} aria-hidden="true" />}
      <span>{item.label === 'Administración' ? 'Administración de catálogos' : item.label}</span><ChevronDown className="sidebar-nav-chevron" size={15} aria-hidden="true" />
    </button>
    <div id={panelId} className={`sidebar-nav-panel${expanded && open ? ' is-open' : ''}`}
      aria-hidden={!(expanded && open)} inert={!(expanded && open)}>
      <div className="sidebar-nav-panel-inner"><div className="sidebar-nav-children">
        {item.children.map(child => <SidebarGroup key={child.path ?? child.label} item={child} expanded={expanded} onExpand={onExpand} onNavigate={onNavigate} depth={depth + 1} />)}
      </div></div>
    </div>
  </div>;
}
