import { useEffect, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import type { SourceLink, SourceNavigationItem } from '../types.ts';

/** A service of the SERVICIOS list with its own pages (Orion, Palo Alto): expands to its links. */
export default function SourceGroup({ source, prefix, links, expanded, onExpand, onNavigate }: {
  source: SourceNavigationItem; prefix: string; links: SourceLink[]; expanded: boolean; onExpand: () => void; onNavigate: () => void;
}) {
  const { pathname } = useLocation();
  const selected = pathname.startsWith(prefix);
  const [open, setOpen] = useState(selected);
  const panelId = useId();

  useEffect(() => { if (selected) setOpen(true); }, [selected]);

  return <div className="sidebar-nav-group">
    <button type="button" className={`source-navigation-item sidebar-nav-trigger${open && expanded ? ' is-open' : ''}`}
      aria-expanded={expanded && open} aria-controls={panelId} title={!expanded ? source.nombre : undefined}
      onClick={() => { if (!expanded) { onExpand(); setOpen(true); } else setOpen(value => !value); }}>
      <img src={source.icono_url} alt="" />
      <span>{source.nombre}</span><ChevronDown className="sidebar-nav-chevron" size={15} aria-hidden="true" />
    </button>
    <div id={panelId} className={`sidebar-nav-panel${expanded && open ? ' is-open' : ''}`}
      aria-hidden={!(expanded && open)} inert={!(expanded && open)}>
      <div className="sidebar-nav-panel-inner"><div className="sidebar-nav-children">
        {links.map(link => <NavLink key={link.path} to={link.path} onClick={onNavigate}
          className={({ isActive }) => `sidebar-nav-link${isActive ? ' is-active' : ''}`}>{link.label}</NavLink>)}
      </div></div>
    </div>
  </div>;
}
