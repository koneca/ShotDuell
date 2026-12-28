import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { defaultBranding, mediaUrl } from '@shotduell/shared';
import { startLive, useApp } from './services/api.ts';
import { Home, Display, Statistics } from './pages/Public.tsx';
import { Bar, Login } from './pages/AuthBar.tsx';
import { Admin } from './pages/Admin.tsx';
import './styles/app.css';
function App() {
  const b = useApp((s) => s.snapshot?.branding) ?? defaultBranding;
  useEffect(() => startLive(), []);
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries({
      primary: b.primary,
      secondary: b.secondary,
      accent: b.accent,
      bg: b.background,
      fg: b.text,
      font:
        b.font === 'mono'
          ? 'ui-monospace, monospace'
          : b.font === 'rounded'
            ? 'ui-rounded, system-ui, sans-serif'
            : 'system-ui, sans-serif',
    }))
      root.style.setProperty('--' + k, v);
    document.title = b.name;
    let icon = document.querySelector<HTMLLinkElement>('link[rel=icon]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.append(icon);
    }
    icon.href = mediaUrl(b.faviconId) ?? '/favicon.svg';
  }, [b]);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Display rotating />} />
        <Route path="/leaderboard" element={<Display />} />
        <Route path="/statistics" element={<Statistics />} />
        <Route path="/bar/login" element={<Login role="bar" />} />
        <Route path="/bar" element={<Bar />} />
        <Route path="/admin/login" element={<Login role="admin" />} />
        <Route path="/admin/*" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
