import { useEffect, useRef, useState } from 'react';
import { Menu, Search } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { canRead, isAdminPath, isAdministrator } from '../../auth/roles.ts';
import { menuPages } from '../sidebar/menu.ts';
import UserMenu from './components/UserMenu.tsx';
import Breadcrumbs from './components/Breadcrumbs.tsx';
import SearchDialog from './components/SearchDialog.tsx';
import { threatPeriodSearch } from '../Dashboard/useThreatPeriod.tsx';

export default function Navbar({ onToggle, expanded }: { onToggle: () => void; expanded: boolean }) {
  const { pathname, search } = useLocation();
  const { session } = useAuth();
  const canAdmin = isAdministrator(session);
  const reader = canRead(session);
  const pages = menuPages().filter(page => canAdmin || (reader && !isAdminPath(page.path)));
  const current = pages.find(page => page.path === pathname);
  const searchParams = new URLSearchParams(search);
  // /monitoreo/amenazas is the general Palo Alto page; with `severidad` it is the detail of one severity.
  const severityDetail = pathname === '/monitoreo/amenazas' && searchParams.has('severidad');
  const title = pathname === '/' ? 'Dashboard' : severityDetail ? 'Amenazas por severidad' : pathname === '/monitoreo/amenazas/ficha' ? 'Ficha de amenaza' : current?.title || 'Página';
  const sections = current?.section.split(' / ').filter(label => label && label !== 'Servicios') ?? [];
  // The dashboard is the root: on / it is the only crumb, elsewhere it is the first link.
  const breadcrumbs = pathname === '/' ? [] : [
    { label: 'Dashboard', to: '/' },
    ...sections.map(label => ({
      label: label === 'Administración' ? 'Administración de catálogos' : label,
      to: label === 'Administración' ? '/catalogos/fuentes'
        : label === 'Consultas' ? '/consultas/eventos'
        : label === 'Palo Alto' ? '/monitoreo/amenazas'
        : '/servicios/orion',
    })),
    // The detail returns to the general page with the same period.
    ...(severityDetail ? [{ label: 'Severidad de amenazas', to: `/monitoreo/amenazas${threatPeriodSearch({ periodo: searchParams.get('periodo') ?? 'today', desde: searchParams.get('desde'), hasta: searchParams.get('hasta') })}` }] : []),
  ];
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const results = pages.filter(page => `${page.section} ${page.title}`.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'))).slice(0, 8);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') setSearchOpen(false);
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen]);
  useEffect(() => { setSearchOpen(false); }, [pathname]);

  return <header className="private-navbar">
    <div className="navbar-leading">
      <button className="navbar-toggle navbar-toggle-mobile" type="button" onClick={onToggle}
        aria-label="Alternar menú lateral" aria-controls="private-sidebar" aria-expanded={expanded}><Menu size={20} aria-hidden="true" /></button>
      <Breadcrumbs breadcrumbs={breadcrumbs} title={title} />
    </div>
    <div className="navbar-actions">
      <button className="navbar-icon-button" type="button" aria-label="Buscar páginas (Ctrl+K)" title="Buscar · Ctrl+K"
        onClick={() => setSearchOpen(true)}><Search size={19} strokeWidth={1.8} aria-hidden="true" /></button>
      <UserMenu />
    </div>
    {searchOpen && <SearchDialog inputRef={searchInput} query={query} onQueryChange={setQuery} results={results}
      onClose={() => setSearchOpen(false)} onSelect={() => { setSearchOpen(false); setQuery(''); }} />}
  </header>;
}
