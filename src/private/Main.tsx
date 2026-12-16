import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './sidebar/Main.tsx';
import Navbar from './navbar/Main.tsx';
import { theme } from '../theme/theme.ts';
import { navigationStyles } from './layoutStyles.ts';

export default function PrivateMain() {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [open, setOpen] = useState(() => !window.matchMedia('(max-width: 800px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)');
    function onViewportChange(event: MediaQueryListEvent) {
      setMobile(event.matches);
      setOpen(!event.matches);
    }
    media.addEventListener('change', onViewportChange);
    return () => media.removeEventListener('change', onViewportChange);
  }, []);
  return <div className={`private-layout${open ? "" : " sidebar-compact"}`} style={theme.cssVariables}>
      <style>{navigationStyles}</style>
    <link rel="stylesheet" href={theme.fonts.stylesheet} />
    <Navbar onToggle={() => setOpen(value => !value)} expanded={open} />
    <div className="private-body">
      <button className={`sidebar-backdrop${mobile && open ? ' is-visible' : ''}`} aria-label="Cerrar menú" tabIndex={mobile && open ? 0 : -1} onClick={() => setOpen(false)} />
      <Sidebar onToggle={() => setOpen(value => !value)} open={open} mobile={mobile}
        onNavigate={() => { if (mobile) setOpen(false); }} />
      <main className="private-content" id="private-content"><Outlet /></main>
    </div>
  </div>;
}
