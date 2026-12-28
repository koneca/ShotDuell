import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LockKeyhole, Undo2, Plus, Check, LogOut } from 'lucide-react';
import { defaultBranding } from '@shotduell/shared';
import type { Auth, Role, Team } from '@shotduell/shared';
import { api, ApiError, message, useApp, uuid } from '../services/api.ts';
import { Alert, Brand, Empty, Status, TeamMark } from '../components/Common.tsx';
export function Login({ role }: { role: Role }) {
  const auth = useApp((s) => s.auth),
    branding = useApp((s) => s.snapshot?.branding) ?? defaultBranding,
    setAuth = useApp((s) => s.setAuth),
    navigate = useNavigate();
  const [secret, setSecret] = useState(''),
    [token, setToken] = useState(''),
    [pin, setPin] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (auth?.role === role || auth?.role === 'admin')
    return <Navigate to={role === 'admin' ? '/admin' : '/bar'} replace />;
  const setup = !!auth?.setupRequired;
  return (
    <main className="login-shell">
      <Link to="/" className="back-link">
        ← Startseite
      </Link>
      <Brand branding={branding} />
      <section className="panel login-panel">
        <div className="nav-icon">
          <LockKeyhole size={28} />
        </div>
        <h1>{setup ? 'Ersteinrichtung' : role === 'admin' ? 'Admin-Anmeldung' : 'Bar-Anmeldung'}</h1>
        <p>
          {setup
            ? 'Lege die Zugangsdaten für deine Installation fest. Den Setup-Code findest du in den Serverlogs.'
            : role === 'admin'
              ? 'Melde dich mit deinem Admin-Passwort an.'
              : 'Gib die Bar-PIN ein.'}
        </p>
        {error && <Alert>{error}</Alert>}
        {setup && role === 'bar' ? (
          <Link className="button primary" to="/admin/login">
            Zur Ersteinrichtung
          </Link>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                const info = setup
                  ? await api<Auth>('/auth/setup', 'POST', { token, password: secret, pin })
                  : await api<Auth>('/auth/' + role, 'POST', { secret });
                setAuth(info);
                navigate(role === 'admin' ? '/admin' : '/bar', { replace: true });
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {setup && (
              <label>
                Setup-Code
                <input
                  autoComplete="off"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
            )}
            <label>
              {setup || role === 'admin' ? 'Admin-Passwort' : 'Bar-PIN'}
              <input
                type="password"
                inputMode={role === 'bar' ? 'numeric' : 'text'}
                autoComplete={setup ? 'new-password' : 'current-password'}
                required
                minLength={setup ? 12 : undefined}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
              />
            </label>
            {setup && (
              <label>
                Bar-PIN (6–12 Ziffern)
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{6,12}"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
              </label>
            )}
            <button className="button primary" disabled={busy}>
              {busy ? 'Bitte warten …' : setup ? 'Installation einrichten' : 'Anmelden'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
type Pending = { teamId: string; requestId: string };
type NewBarTeam = {
  eventId: string;
  requestId: string;
  name: string;
  shortName: string;
  color: string;
  emoji: string;
};
export function Bar() {
  const { auth, snapshot, connected, refresh, setAuth } = useApp();
  const [pending, setPending] = useState<Pending | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [feedback, setFeedback] = useState(''),
    [last, setLast] = useState<{ id: string; teamId: string; eventId: string; at: number } | null>(null),
    [undoRequest, setUndoRequest] = useState<string | null>(null),
    [newTeam, setNewTeam] = useState<NewBarTeam | null>(null),
    [creating, setCreating] = useState(false),
    [createError, setCreateError] = useState(''),
    [uncertainTeam, setUncertainTeam] = useState(false);
  const event = snapshot?.event,
    teams = snapshot?.teams.filter((t) => t.active) ?? [];
  useEffect(() => {
    setLast(null);
    setPending(null);
    setUndoRequest(null);
    setFeedback('');
    setNewTeam(null);
    setCreateError('');
    setUncertainTeam(false);
  }, [event?.id, auth?.csrf]);
  if (!auth) return <main className="center-screen">Anmeldung wird geprüft …</main>;
  if (!auth.role) return <Navigate to="/bar/login" replace />;
  function openCreate() {
    if (!event || !connected || busy || pending || creating) return;
    const palette = ['#e879f9', '#36cfff', '#ff3864', '#39ff88', '#ffe44a', '#a78bfa'];
    setNewTeam({
      eventId: event.id,
      requestId: uuid(),
      name: '',
      shortName: '',
      color:
        palette.find((color) => !teams.some((t) => t.color === color)) ??
        palette[teams.length % palette.length],
      emoji: '',
    });
    setCreateError('');
    setUncertainTeam(false);
  }
  async function createTeam() {
    if (!newTeam || !connected || creating) return;
    setCreating(true);
    setCreateError('');
    setError('');
    setFeedback('');
    try {
      const team = await api<Team>('/bar/teams', 'POST', newTeam);
      setNewTeam(null);
      setUncertainTeam(false);
      setFeedback(team.name + ' · Team angelegt');
      await refresh();
    } catch (e) {
      // Retain the same request ID; freeze edits if the response might have been lost.
      const uncertain = !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
      setUncertainTeam(uncertain);
      setCreateError(
        message(e) +
          (uncertain ? ' Der Status ist unklar. Dieselbe Anfrage kann erneut gesendet werden.' : ''),
      );
      await refresh();
    } finally {
      setCreating(false);
    }
  }
  async function book(item: Pending) {
    if (busy || !connected) return;
    setBusy(true);
    setPending(item);
    setError('');
    setFeedback('');
    try {
      const res = await api<{ id: string }>('/teams/' + item.teamId + '/shots', 'POST', {
        requestId: item.requestId,
      });
      setLast({ id: res.id, teamId: item.teamId, eventId: event!.id, at: Date.now() });
      setUndoRequest(null);
      setPending(null);
      setFeedback((teams.find((t) => t.id === item.teamId)?.name ?? 'Team') + ' · gespeichert');
      await refresh();
    } catch (e) {
      setError(message(e));
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) setPending(null);
    } finally {
      setTimeout(() => setBusy(false), 250);
    }
  }
  async function undo() {
    if (!last || busy || !connected) return;
    setBusy(true);
    setError('');
    const requestId = undoRequest ?? uuid();
    setUndoRequest(requestId);
    try {
      await api('/shots/' + last.id + '/reverse', 'POST', { requestId });
      setLast(null);
      setUndoRequest(null);
      setFeedback('Erfassung rückgängig gemacht');
      await refresh();
    } catch (e) {
      setError(message(e));
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        setLast(null);
        setUndoRequest(null);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="page-shell bar-shell">
      <header className="page-header">
        <Link to="/" className="back-link">
          ← Startseite
        </Link>
        <div className="actions">
          <Status />
          <button
            className="icon-btn"
            title="Abmelden"
            onClick={async () => {
              try {
                await api('/auth/logout', 'POST');
                setAuth({ role: null, csrf: null, setupRequired: false });
              } catch (e) {
                setError(message(e));
              }
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <Brand branding={snapshot?.branding ?? defaultBranding} />
      <div className="heading-row">
        <div>
          <p className="eyebrow">{event?.name ?? 'Kein Event aktiv'}</p>
          <h1>Bar · Erfassung</h1>
          <p>Team antippen, um eine Erfassung zu speichern.</p>
        </div>
        <div className="actions bar-heading-actions">
          <div className="small-total">
            <span>Gesamt</span>
            <strong>{snapshot?.teams.reduce((s, t) => s + t.count, 0) ?? 0}</strong>
          </div>
          <button
            type="button"
            className="button secondary"
            onClick={openCreate}
            disabled={!event || !connected || busy || !!pending || creating}
          >
            <Plus size={19} /> Team hinzufügen
          </button>
        </div>
      </div>
      {!connected && <Alert>Verbindung unterbrochen. Neue Erfassungen sind gesperrt.</Alert>}
      {error && <Alert>{error}</Alert>}
      {pending && !busy && (
        <div className="panel">
          <p>Der Status der letzten Anfrage ist unklar. Wiederholen verwendet dieselbe Anfrage-ID.</p>
          <button className="button primary" disabled={!connected} onClick={() => void book(pending)}>
            Anfrage erneut senden
          </button>
        </div>
      )}
      {feedback && (
        <div className="success" role="status">
          <Check size={18} />
          {feedback}
        </div>
      )}
      {!event || !teams.length ? (
        <Empty
          title={!event ? 'Kein aktives Event' : 'Noch keine Teams'}
          description={
            event
              ? 'Über „Team hinzufügen“ legst du das erste Team an.'
              : 'Die Administration kann eine Veranstaltung starten.'
          }
        />
      ) : (
        <div className="bar-grid">
          {teams.map((t) => (
            <button
              key={t.id}
              className="bar-team"
              style={{ '--team-color': t.color } as React.CSSProperties}
              disabled={!connected || busy || !!pending}
              onClick={() => void book({ teamId: t.id, requestId: uuid() })}
            >
              <TeamMark team={t} size={62} />
              <h2>{t.name}</h2>
              <strong>{t.count}</strong>
              <span className="capture-label">
                <Plus size={19} /> Erfassen
              </span>
            </button>
          ))}
        </div>
      )}
      {newTeam && (
        <div className="modal-backdrop">
          <section
            className="modal panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bar-create-title"
          >
            <h2 id="bar-create-title">Team hinzufügen</h2>
            <p>
              Neues Team für {event?.name}. Teamlogos und weitere Änderungen bleiben in der
              Administration.
            </p>
            {createError && <Alert>{createError}</Alert>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void createTeam();
              }}
            >
              <fieldset disabled={creating || uncertainTeam} className="bar-create-fields">
                <label>
                  Name{' '}
                  <input
                    autoFocus
                    required
                    maxLength={70}
                    value={newTeam.name}
                    onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })}
                  />
                </label>
                <label>
                  Kurzname (optional){' '}
                  <input
                    maxLength={24}
                    value={newTeam.shortName}
                    onChange={(e) => setNewTeam({ ...newTeam, shortName: e.target.value })}
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Farbe{' '}
                    <input
                      type="color"
                      value={newTeam.color}
                      onChange={(e) => setNewTeam({ ...newTeam, color: e.target.value })}
                    />
                  </label>
                  <label>
                    Emoji (optional){' '}
                    <input
                      maxLength={20}
                      value={newTeam.emoji}
                      onChange={(e) => setNewTeam({ ...newTeam, emoji: e.target.value })}
                    />
                  </label>
                </div>
              </fieldset>
              <div className="actions">
                <button
                  className="button primary"
                  disabled={!connected || creating || !newTeam.name.trim()}
                >
                  {creating ? 'Wird gespeichert …' : uncertainTeam ? 'Erneut senden' : 'Team anlegen'}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={creating}
                  onClick={() => {
                    setNewTeam(null);
                    setUncertainTeam(false);
                  }}
                >
                  Abbrechen
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      <div className="bar-actions">
        <button
          className="button secondary"
          disabled={!last || busy || !!pending || !connected}
          onClick={() => void undo()}
        >
          <Undo2 size={18} /> Letzte eigene Erfassung rückgängig
        </button>
        <small>Auch alkoholfreie Getränke können erfasst werden.</small>
      </div>
    </main>
  );
}
