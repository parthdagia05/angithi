import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Camera, House, LayoutGrid, Flame } from 'lucide-react';
import { LangProvider, useLang } from './i18n';
import { SoundProvider } from './sound';
import { USE_MOCK } from './api';
import Home from './pages/Home';
import Rooms from './pages/Rooms';
import Check from './pages/Check';
import Family from './pages/Family';

function Shell() {
  const { t, lang, setLang } = useLang();
  const isHome = useLocation().pathname === '/';
  // Exactly three destinations. Incidents (/family) and the simulator are reached from inside them.
  const nav = [
    { to: '/', icon: House, label: t('navHome'), end: true },
    { to: '/rooms', icon: LayoutGrid, label: t('navRooms'), end: false },
    { to: '/check', icon: Camera, label: t('navCheck'), end: false },
  ];
  return (
    <div className="app">
      <nav className="rail" aria-label="Main">
        <div className="logo" aria-hidden><Flame size={24} /></div>
        {nav.map(({ to, icon: Icon, label, end }) => (
          <NavLink key={to} to={to} end={end} className="rail-link" title={label}>
            <Icon size={22} aria-hidden /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className={'main' + (isHome ? ' main-home' : '')}>
        <header className="top">
          <div>
            <h1 className="brand">Angithi <small>{t('appTagline')}</small></h1>
            <a className="disclaimer-link" href="#footer">{t('notCertified')}</a>
          </div>
          <div className="top-right">
            {USE_MOCK && <span className="chip chip-sim">MOCK</span>}
            <button className="btn btn-ghost" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label="Language">
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
          </div>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/rooms/:id" element={<Rooms />} />
            <Route path="/check" element={<Check />} />
            <Route path="/family" element={<Family />} />
          </Routes>
        </main>
        <footer id="footer">{t('footer')}</footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <SoundProvider>
        <Shell />
      </SoundProvider>
    </LangProvider>
  );
}
