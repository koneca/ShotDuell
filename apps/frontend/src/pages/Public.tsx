import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  MonitorSmartphone,
  Settings,
  Grid2X2,
  GlassWater,
} from 'lucide-react';
import { defaultBranding, selectTeams } from '@shotduell/shared';
import type { EventRecord, Snapshot } from '@shotduell/shared';
import { useApp, api, eventPath, message } from '../services/api.ts';
import {
  Alert,
  Brand,
  Empty,
  ScreenTools,
  Status,
  TeamMark,
  DisplayArtwork,
  artworkInset,
} from '../components/Common.tsx';
import { TeamChart, StatsChart, Summary } from '../components/Charts.tsx';
export function Home() {
  const snapshot = useApp((s) => s.snapshot),
    branding = snapshot?.branding ?? defaultBranding;
  const cards = [
    {
      icon: MonitorSmartphone,
      name: 'Live-Dashboard',
      desc: 'Großbildschirm mit automatischem Ansichtswechsel',
      to: '/dashboard',
    },
    {
      icon: ChartNoAxesCombined,
      name: 'Statistik',
      desc: 'Zeitverlauf und vergangene Veranstaltungen',
      to: '/statistics',
    },
    { icon: Grid2X2, name: 'Bar', desc: 'Teams auswählen und Erfassungen buchen', to: '/bar' },
    {
      icon: Settings,
      name: 'Administration',
      desc: 'Teams, Events, Branding und Einstellungen',
      to: '/admin',
    },
  ];
  return (
    <main className="home-shell">
      <header className="home-header">
        <Brand branding={branding} />
        <Status />
      </header>
      <section className="home-hero">
        <div className="hero-eyebrow">
          <span className="live-dot" /> {snapshot?.event?.name ?? 'Event-Management'}
        </div>
        <h1>
          Dein Event.
          <br />
          <em>Live im Blick.</em>
        </h1>
        <p>Die zentrale Übersicht für Teams, Erfassungen und Statistiken in deinem lokalen Netzwerk.</p>
      </section>
      <div className="nav-grid">
        {cards.map(({ icon: Icon, name, desc, to }) => (
          <Link className="nav-card" key={to} to={to}>
            <div className="nav-icon">
              <Icon size={28} />
            </div>
            <ArrowUpRight className="nav-arrow" size={20} />
            <h2>{name}</h2>
            <p>{desc}</p>
          </Link>
        ))}
      </div>
      <footer className="home-footer">
        <GlassWater size={16} /> Auch alkoholfreie Erfassungen möglich. Teilnahme ist freiwillig.
      </footer>
    </main>
  );
}
export function Display({ rotating = false }: { rotating?: boolean }) {
  const snapshot = useApp((s) => s.snapshot),
    err = useApp((s) => s.error);
  const [index, setIndex] = useState(0),
    [elapsed, setElapsed] = useState(0),
    [clock, setClock] = useState(Date.now());
  const rotation = useMemo(
    () => snapshot?.dashboard.rotation.filter((r) => r.enabled) ?? [],
    [JSON.stringify(snapshot?.dashboard.rotation)],
  );
  const entry = rotation[index % Math.max(1, rotation.length)];
  const seconds = entry?.seconds ?? 30,
    view = rotating ? (entry?.view ?? 'teams') : 'teams';
  useEffect(() => {
    setIndex(0);
    setElapsed(0);
  }, [rotation]);
  useEffect(() => {
    if (!rotating) return;
    const start = performance.now(),
      timer = setInterval(() => {
        const value = (performance.now() - start) / 1000;
        if (value >= seconds) {
          setElapsed(0);
          setIndex((i) => i + 1);
        } else setElapsed(value);
      }, 100);
    return () => clearInterval(timer);
  }, [index, seconds, rotating, rotation]);
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!snapshot)
    return (
      <main className="center-screen">
        <Empty
          title="Dashboard wird geladen"
          description={err || 'Verbindung zum Server wird aufgebaut.'}
        />
      </main>
    );
  const { branding: b, dashboard: d } = snapshot,
    active = snapshot.teams.filter((t) => t.active),
    visible = selectTeams(snapshot.teams, d),
    total = snapshot.teams.reduce((s, t) => s + t.count, 0);
  return (
    <main className={'display ' + (d.hideCursor && rotating ? 'hide-cursor' : '')}>
      <DisplayArtwork branding={b} />
      <div className="display-safe-area" style={{ inset: artworkInset(b) }}>
        <div className="display-inner">
          <header className="display-header">
            <Brand branding={b} />
            <div className="display-meta">
              <Status />
              {b.showClock && (
                <span className="clock">
                  {new Intl.DateTimeFormat('de-DE', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    timeZone: d.timezone,
                  }).format(clock)}
                </span>
              )}
              <ScreenTools />
            </div>
          </header>
          <div className="display-heading">
            <div>
              <p className="eyebrow">{snapshot.event?.name ?? 'Kein Event aktiv'}</p>
              {(view === 'teams'
                ? d.teamTitle
                : view === 'statistics'
                  ? d.statisticsTitle
                  : 'Eventübersicht'
              ).trim() && (
                <h1>
                  {view === 'teams'
                    ? d.teamTitle
                    : view === 'statistics'
                      ? d.statisticsTitle
                      : 'Eventübersicht'}
                </h1>
              )}
            </div>
            <div className="display-count">
              <span>Gesamt erfasst</span>
              <strong>{total}</strong>
            </div>
          </div>
          {err && <div className="offline-banner">{err} · Zuletzt gespeicherter Stand</div>}
          <section className="display-content" key={view}>
            {view === 'teams' ? (
              <TeamChart snapshot={snapshot} />
            ) : view === 'statistics' ? (
              <StatsChart snapshot={snapshot} />
            ) : (
              <Summary snapshot={snapshot} />
            )}
          </section>
          <footer className="display-footer">
            <span>
              {view === 'teams'
                ? visible.length + ' von ' + active.length + ' aktiven Teams'
                : snapshot.teams.length + ' Teams'}{' '}
              · {b.footer || 'Live-Erfassung'}
            </span>
            <span>{rotating ? 'Automatischer Ansichtswechsel' : 'Feste Ansicht'}</span>
          </footer>
          {rotating && d.progress && (
            <div className="rotation-track">
              <div style={{ width: `${Math.min(100, (elapsed / seconds) * 100)}%` }} />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
export function Statistics() {
  const active = useApp((s) => s.snapshot),
    [events, setEvents] = useState<EventRecord[]>([]),
    [eventId, setEventId] = useState(''),
    [historic, setHistoric] = useState<Snapshot | null>(null),
    [error, setError] = useState(''),
    [excluded, setExcluded] = useState<string[]>([]),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('');
  useEffect(() => {
    void api<EventRecord[]>('/events')
      .then(setEvents)
      .catch((e) => setError(message(e)));
  }, [active?.revision]);
  useEffect(() => {
    let canceled = false;
    if (eventId)
      void api<Snapshot>(eventPath('/snapshot', eventId))
        .then((s) => {
          if (!canceled) setHistoric(s);
        })
        .catch((e) => setError(message(e)));
    else setHistoric(null);
    return () => {
      canceled = true;
    };
  }, [eventId, active?.revision]);
  const snapshot = eventId ? historic : active,
    ids = snapshot?.teams.filter((t) => !excluded.includes(t.id)).map((t) => t.id);
  return (
    <main className="page-shell">
      <header className="page-header">
        <Link to="/" className="back-link">
          ← Startseite
        </Link>
        <Status />
      </header>
      <Brand branding={snapshot?.branding ?? defaultBranding} />
      <div className="heading-row">
        <div>
          <p className="eyebrow">Veranstaltungsdaten</p>
          <h1>Statistik</h1>
        </div>
        <Link className="button secondary" to="/dashboard">
          Dashboard öffnen
        </Link>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="filter-bar">
        <label>
          Veranstaltung
          <select
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setExcluded([]);
              setFrom('');
              setTo('');
            }}
          >
            <option value="">Aktuelles Event</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {new Date(e.createdAt).toLocaleDateString('de-DE')}
              </option>
            ))}
          </select>
        </label>
        <label>
          Von (lokale Gerätezeit)
          <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Bis (lokale Gerätezeit)
          <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button
          className="button secondary"
          onClick={() => {
            setFrom('');
            setTo('');
            setExcluded([]);
          }}
        >
          Zurücksetzen
        </button>
      </div>
      {snapshot ? (
        <>
          <Summary snapshot={snapshot} />
          <section className="panel statistics-panel">
            {snapshot.dashboard.statisticsTitle.trim() && <h2>{snapshot.dashboard.statisticsTitle}</h2>}
            {from && to && new Date(from) > new Date(to) ? (
              <Alert>Der Startzeitpunkt liegt nach dem Endzeitpunkt.</Alert>
            ) : (
              <StatsChart
                snapshot={snapshot}
                selected={ids}
                from={from ? new Date(from).getTime() : undefined}
                to={to ? new Date(to).getTime() : undefined}
              />
            )}
          </section>
          <section className="panel">
            <h2>Teams und Verteilung</h2>
            <p className="muted">
              Gesamtwerte des ausgewählten Events. Die Häkchen filtern das Zeitverlaufsdiagramm.
            </p>
            <div className="distribution">
              {snapshot.teams.map((t) => (
                <div key={t.id} className="distribution-row">
                  <TeamMark team={t} size={30} />
                  <span>
                    {t.name}
                    {!t.active ? ' (archiviert)' : ''}
                  </span>
                  <div className="horizontal-track">
                    <div
                      style={{
                        width: `${(t.count / Math.max(1, ...snapshot.teams.map((t) => t.count))) * 100}%`,
                        background: t.color,
                      }}
                    />
                  </div>
                  <b style={{ color: t.color }}>{t.count}</b>
                </div>
              ))}
            </div>
            <div className="team-filters">
              {snapshot.teams.map((t) => (
                <label key={t.id} className="filter-team">
                  <input
                    type="checkbox"
                    checked={!excluded.includes(t.id)}
                    onChange={() =>
                      setExcluded((old) =>
                        old.includes(t.id) ? old.filter((x) => x !== t.id) : [...old, t.id],
                      )
                    }
                  />
                  <TeamMark team={t} size={30} />
                  {t.name}
                  <strong style={{ color: t.color }}>{t.count}</strong>
                </label>
              ))}
            </div>
          </section>
        </>
      ) : (
        <Empty title="Statistik wird geladen" description="Bitte warten." />
      )}
    </main>
  );
}
