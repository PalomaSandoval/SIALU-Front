import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface Crumb { label: string; to: string }

/** Route to the current page; the last item is the page title. */
export default function Breadcrumbs({ breadcrumbs, title }: { breadcrumbs: Crumb[]; title: string }) {
  return <nav className="navbar-breadcrumb" aria-label="Ruta de navegación">
        <ol>{breadcrumbs.map(crumb => <li key={`${crumb.label}-${crumb.to}`}>
          {crumb.label === 'Orion' ? <span>{crumb.label}</span> : <Link to={crumb.to}>{crumb.label}</Link>}
          <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />
        </li>)}<li><span aria-current="page">{title}</span></li></ol>
      </nav>;
}
