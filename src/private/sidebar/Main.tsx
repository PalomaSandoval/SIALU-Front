import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { Link } from 'react-router-dom';
import { menu } from './menu.ts';
import SidebarGroup from './components/SidebarGroup.tsx';
import SourceGroup from './components/SourceGroup.tsx';
import type { SourceLink, SourceNavigationItem } from './types.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { canRead, isAdministrator } from '../../auth/roles.ts';
import { request } from '../../services/api.ts';

export const SOURCE_ICONS_UPDATED = 'sialu:source-icons-updated';

/** Services with their own pages: path prefix that opens the group, and its links. */
const SOURCE_GROUPS: { match: RegExp; prefix: string; links: SourceLink[] }[] = [
  { match: /orion/i, prefix: '/servicios/orion/', links: [{ label: 'Reporte mensual', path: '/servicios/orion/reporte-mensual' }] },
  { match: /palo\s*alto/i, prefix: '/monitoreo/amenazas', links: [{ label: 'Severidad de amenazas', path: '/monitoreo/amenazas' }] },
];

export default function Sidebar({ open, mobile, onToggle, onNavigate }: { open: boolean; mobile: boolean; onToggle: () => void; onNavigate: () => void }) {
  const [sources, setSources] = useState<SourceNavigationItem[]>([]);
  const { session } = useAuth();
  const canAdmin = isAdministrator(session);
  const reader = canRead(session);
  // Administración (catálogos) is for administrators only; the rest is read access (ADMINISTRADOR or LECTURA).
  const navigation = menu.filter(item => item.label !== 'Servicios' && (canAdmin || (reader && item.label !== 'Administración')));
  const loadSources = useCallback(() => {
    if (!reader) { setSources([]); return; }
    void request<{ data: SourceNavigationItem[] }>('/fuentes-navegacion')
      .then(result => setSources(result.data))
      .catch(() => setSources([]));
  }, [reader]);

  useEffect(() => {
    loadSources();
    window.addEventListener(SOURCE_ICONS_UPDATED, loadSources);
    return () => window.removeEventListener(SOURCE_ICONS_UPDATED, loadSources);
  }, [loadSources]);

  return <aside id="private-sidebar" className={`private-sidebar${open ? ' is-open' : mobile ? ' is-mobile-closed' : ' is-collapsed'}`} inert={mobile && !open}>
    <div className="sidebar-brand">
      <Link to="/" className="sidebar-brand-link" aria-label="SIALU · Inicio" title={!open ? 'SIALU · Inicio' : undefined} onClick={onNavigate}>
        <img src="/images/navbarUACH.png" alt="" />
        <img src="/images/loginCERT.png" alt="" />
        <span>SIALU</span>
      </Link>
      <button className="navbar-toggle sidebar-toggle" type="button" onClick={onToggle}
        aria-label={open ? 'Colapsar menú lateral' : 'Expandir menú lateral'} aria-controls="private-sidebar" aria-expanded={open}
        title={open ? 'Colapsar menú' : 'Expandir menú'}><Menu size={20} aria-hidden="true" /></button>
    </div>
    <div className="sidebar-scroll">
      <nav className="sidebar-main-nav" aria-label="Navegación principal">
        {navigation.map(item => <SidebarGroup key={item.label} item={item}
          expanded={open} onExpand={onToggle} onNavigate={onNavigate} />)}
      </nav>
      {sources.length > 0 && <div className="sidebar-bottom">
        <nav className="source-navigation" aria-label="Servicios">
          <div className="sidebar-section-label">SERVICIOS</div>
          {sources.map(source => {
            const group = SOURCE_GROUPS.find(item => item.match.test(source.nombre));
            return group
            ? <SourceGroup key={source.id} source={source} prefix={group.prefix} links={group.links} expanded={open} onExpand={onToggle} onNavigate={onNavigate} />
            : <button key={source.id} type="button" className="source-navigation-item"
              aria-label={`Aplicación ${source.nombre}; página próximamente`}
              title={`${source.nombre} · Próximamente`}>
              <img src={source.icono_url} alt="" />
              <span>{source.nombre}</span>
            </button>;
          })}
        </nav>
      </div>}
    </div>
  </aside>;
}
