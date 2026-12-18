import { NavLink, Route, Routes } from 'react-router-dom';
import { Camera, LayoutDashboard, Users, Bell, Flame } from 'lucide-react';
import { LangProvider, useLang } from './i18n';
import { SoundProvider } from './sound';
import { USE_MOCK } from './api';
import Dashboard from './pages/Dashboard';
import Check from './pages/Check';
import Family from './pages/Family';

function Shell() {
  const { t, lang, setLang } = useLang();
  const nav = [
    { to: '/', icon: Camera, label: t('navCheck'), end: true },
    { to: '/dashboard', icon: LayoutDashboard, label: t('navDashboard') },
    { to: '/family', icon: Users, label: t('navFamily') },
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
      <div className="main">
        <header className="top">
          <div>
            <h1 className="brand">Ember Watch <small>{t('appTagline')}</small></h1>
            <a className="disclaimer-link" href="#footer">{t('notCertified')}</a>
          </div>
          <div className="top-right">
            {USE_MOCK && <span className="chip chip-sim">MOCK</span>}
            <button className="btn btn-ghost" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label="Language">
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <span className="icon-btn" aria-hidden><Bell size={18} /></span>
          </div>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Check />} />
            <Route path="/dashboard" element={<Dashboard />} />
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
