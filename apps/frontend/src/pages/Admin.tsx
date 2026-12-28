import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Monitor,
  Palette,
  History,
  Shield,
  Database,
  LogOut,
  Plus,
  Pencil,
  Archive,
  Trash2,
  ArrowUp,
  ArrowDown,
  Download,
  Check,
  ExternalLink,
} from 'lucide-react';
import type {
  Branding,
  DashboardSettings,
  EventRecord,
  Snapshot,
  Team,
  TeamInput,
  Shot,
} from '@shotduell/shared';
import { defaultBranding, defaultDashboard } from '@shotduell/shared';
import { api, download, eventPath, message, useApp, uuid } from '../services/api.ts';
import {
  Alert,
  Brand,
  Empty,
  Status,
  TeamMark,
  Upload,
  DisplayArtwork,
  artworkInset,
} from '../components/Common.tsx';
import { TeamChart, StatsChart, Summary } from '../components/Charts.tsx';
const nav = [
  { to: '/admin', name: 'Übersicht', icon: LayoutDashboard },
  { to: '/admin/teams', name: 'Teams', icon: Users },
  { to: '/admin/events', name: 'Events', icon: CalendarDays },
  { to: '/admin/dashboard', name: 'Dashboard', icon: Monitor },
  { to: '/admin/branding', name: 'Branding', icon: Palette },
  { to: '/admin/history', name: 'Verlauf', icon: History },
  { to: '/admin/security', name: 'Sicherheit', icon: Shield },
  { to: '/admin/backup', name: 'Backup', icon: Database },
];
type Global = { branding: Branding; dashboard: DashboardSettings; autoBackup: boolean };
type Context = {
  events: EventRecord[];
  activeEvent: EventRecord | null;
  ready: boolean;
  busy: boolean;
  selected: string;
  setSelected: (id: string) => void;
  snapshot: Snapshot | null;
  preview: Snapshot;
  global: Global | null;
  reload: () => Promise<void>;
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
};
const demoPreview: Snapshot = {
  event: {
    id: 'preview',
    name: 'Beispielansicht',
    status: 'draft',
    createdAt: 0,
    startedAt: null,
    endedAt: null,
  },
  teams: [
    {
      id: 'preview-a',
      eventId: 'preview',
      name: 'Team A',
      shortName: '',
      color: '#ff3864',
      emoji: '🦊',
      logoId: null,
      sortOrder: 0,
      active: true,
      count: 12,
    },
    {
      id: 'preview-b',
      eventId: 'preview',
      name: 'Team B',
      shortName: '',
      color: '#36cfff',
      emoji: '🐺',
      logoId: null,
      sortOrder: 1,
      active: true,
      count: 9,
    },
    {
      id: 'preview-c',
      eventId: 'preview',
      name: 'Team C',
      shortName: '',
      color: '#39ff88',
      emoji: '🐸',
      logoId: null,
      sortOrder: 2,
      active: true,
      count: 5,
    },
    {
      id: 'preview-d',
      eventId: 'preview',
      name: 'Team D',
      shortName: '',
      color: '#ffe44a',
      emoji: '🦁',
      logoId: null,
      sortOrder: 3,
      active: true,
      count: 3,
    },
  ],
  shots: [],
  branding: defaultBranding,
  dashboard: defaultDashboard,
  revision: 0,
};
const EventSelect = ({ ctx, global = false }: { ctx: Context; global?: boolean }) => (
  <label className="event-select">
    Veranstaltung
    <select
      value={ctx.selected}
      disabled={global && (!ctx.ready || ctx.busy)}
      onChange={(e) => ctx.setSelected(e.target.value)}
    >
      {global && <option value="">Globaler Standard</option>}
      {!global && <option value="">Event auswählen</option>}
      {ctx.events.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name} · {stateLabel(e.status)}
        </option>
      ))}
    </select>
  </label>
);
const stateLabel = (status: string) =>
  ({ draft: 'Entwurf', active: 'Aktiv', ended: 'Beendet', archived: 'Archiviert' })[status] ?? status;
const editable = (s: Snapshot | null) => !!s?.event && ['draft', 'active'].includes(s.event.status);
// A settings page always makes the persisted target explicit. Editing the
// global default does not overwrite existing event-specific overrides.
function SettingsScope({ ctx }: { ctx: Context }) {
  const event = ctx.events.find((e) => e.id === ctx.selected) ?? ctx.snapshot?.event;
  const isLive = !!ctx.selected && ctx.selected === ctx.activeEvent?.id;
  return (
    <section className="settings-scope" aria-label="Bearbeitungsbereich">
      <EventSelect ctx={ctx} global />
      <div className="settings-scope-info">
        {!ctx.ready ? (
          <span className="muted">Einstellungen werden geladen …</span>
        ) : ctx.selected ? (
          <>
            <div className="actions">
              <strong>Bearbeitet: {event?.name ?? 'Veranstaltung'}</strong>
              {event && (
                <span className={'pill ' + (isLive ? 'active' : '')}>{stateLabel(event.status)}</span>
              )}
              {isLive && <span className="pill active">Live-Dashboard</span>}
            </div>
            <small className="muted">
              {isLive
                ? 'Gespeicherte Änderungen erscheinen direkt im Live-Dashboard.'
                : editable(ctx.snapshot)
                  ? 'Änderungen betreffen nur diese Veranstaltung, nicht das aktuelle Live-Dashboard.'
                  : 'Diese Veranstaltung ist abgeschlossen oder wird geladen. Bearbeitung ist nicht möglich.'}
            </small>
          </>
        ) : (
          <>
            <strong>Bearbeitet: Globaler Standard</strong>
            <small className="muted">
              Gilt nur für Events ohne eigene Einstellungen. Events mit eigenen Einstellungen bleiben
              unverändert.
            </small>
          </>
        )}
        {ctx.ready && ctx.activeEvent && !isLive && (
          <button
            type="button"
            className="button secondary scope-live-button"
            disabled={ctx.busy}
            onClick={() => ctx.setSelected(ctx.activeEvent!.id)}
          >
            Aktives Event bearbeiten
          </button>
        )}
      </div>
    </section>
  );
}
function ResetSettingsButton({
  ctx,
  kind,
  onReset,
  disabled,
}: {
  ctx: Context;
  kind: 'branding' | 'dashboard';
  onReset: (value: Branding | DashboardSettings) => void;
  disabled: boolean;
}) {
  const endpoint = kind === 'branding' ? '/branding' : '/settings';
  const name = kind === 'branding' ? 'Branding' : 'Dashboard';
  const global = !ctx.selected;
  const confirmReset = async () => {
    const eventName = ctx.snapshot?.event?.name ?? 'diese Veranstaltung';
    const prompt = global
      ? name +
        ' auf Werkseinstellungen zurücksetzen? Der globale Standard wird sofort gespeichert. Events mit eigenen Einstellungen und alle Veranstaltungsdaten bleiben unverändert. Ungespeicherte Änderungen gehen verloren.'
      : name +
        ' für „' +
        eventName +
        '“ auf den globalen Standard zurücksetzen? Eigene Event-Einstellungen und ungespeicherte Änderungen gehen verloren. Teams und Buchungen bleiben erhalten.';
    if (!confirm(prompt)) return;
    await ctx.run(
      async () => {
        const value = global
          ? await api<Branding | DashboardSettings>(
              endpoint,
              'PATCH',
              kind === 'branding' ? defaultBranding : defaultDashboard,
            )
          : (
              await api<{ ok: boolean; value: Branding | DashboardSettings }>(
                eventPath(endpoint + '/override', ctx.selected),
                'DELETE',
              )
            ).value;
        onReset(structuredClone(value));
      },
      global ? name + ' auf Werkseinstellungen zurückgesetzt' : 'Globaler Standard übernommen',
    );
  };
  return (
    <button
      type="button"
      className="button secondary"
      disabled={disabled}
      onClick={() => void confirmReset()}
    >
      {global ? 'Werkseinstellungen' : 'Standard übernehmen'}
    </button>
  );
}
const newTeam: TeamInput = {
  name: '',
  shortName: '',
  color: '#e879f9',
  emoji: '',
  logoId: null,
  sortOrder: 0,
};
function TeamAdmin({ ctx }: { ctx: Context }) {
  const [edit, setEdit] = useState<TeamInput | null>(null),
    [teamId, setTeamId] = useState(''),
    [correction, setCorrection] = useState<Team | null>(null),
    [delta, setDelta] = useState(0),
    [note, setNote] = useState('');
  useEffect(() => {
    setEdit(null);
    setCorrection(null);
  }, [ctx.selected]);
  const teams = ctx.snapshot?.teams ?? [],
    canEdit = editable(ctx.snapshot);
  function open(t?: Team) {
    setTeamId(t?.id ?? '');
    setEdit(
      t
        ? {
            name: t.name,
            shortName: t.shortName,
            color: t.color,
            emoji: t.emoji,
            logoId: t.logoId,
            sortOrder: t.sortOrder,
          }
        : { ...newTeam, sortOrder: teams.length ? Math.max(...teams.map((t) => t.sortOrder)) + 1 : 0 },
    );
  }
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Verwaltung</p>
          <h1>Teams</h1>
          <p>Teams, Logos und Erfassungen pro Veranstaltung.</p>
        </div>
        <button className="button primary" disabled={!canEdit} onClick={() => open()}>
          <Plus size={18} /> Team erstellen
        </button>
      </div>
      <EventSelect ctx={ctx} />
      {!ctx.selected ? (
        <Empty title="Veranstaltung auswählen" description="Lege bei Bedarf zuerst ein Event an." />
      ) : (
        <section className="panel">
          {teams.length === 0 ? (
            <Empty title="Noch keine Teams" description="Erstelle das erste Team für dieses Event." />
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Team</th>
                    <th>Erfassungen</th>
                    <th>Reihenfolge</th>
                    <th>Status</th>
                    <th>Aktionen</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div className="team-cell">
                          <TeamMark team={t} />
                          <div>
                            <b>{t.name}</b>
                            <small>{t.shortName || t.color}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: t.color }}>{t.count}</strong>
                      </td>
                      <td>{t.sortOrder}</td>
                      <td>
                        <span className={'pill ' + (t.active ? 'active' : '')}>
                          {t.active ? 'Aktiv' : 'Archiviert'}
                        </span>
                      </td>
                      <td>
                        <div className="actions">
                          <button
                            className="icon-btn"
                            disabled={!canEdit}
                            title="Bearbeiten"
                            onClick={() => open(t)}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            disabled={ctx.snapshot?.event?.status !== 'active'}
                            title="Zähler korrigieren"
                            onClick={() => {
                              setCorrection(t);
                              setDelta(0);
                              setNote('');
                            }}
                          >
                            <Plus size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            title={t.active ? 'Archivieren' : 'Reaktivieren'}
                            disabled={!canEdit}
                            onClick={() => {
                              if (
                                t.active &&
                                !confirm('Team archivieren? Die Historie bleibt erhalten.')
                              )
                                return;
                              void ctx.run(
                                () =>
                                  api(
                                    '/teams/' + t.id + (t.active ? '' : '/reactivate'),
                                    t.active ? 'DELETE' : 'POST',
                                  ),
                                t.active ? 'Team archiviert' : 'Team reaktiviert',
                              );
                            }}
                          >
                            <Archive size={16} />
                          </button>
                          <button
                            title="Endgültig löschen (nur ohne Historie)"
                            className="icon-btn danger"
                            disabled={!canEdit}
                            onClick={() => {
                              if (
                                confirm(
                                  'Team endgültig löschen? Nur Teams ohne Historie können gelöscht werden.',
                                )
                              )
                                void ctx.run(
                                  () => api('/teams/' + t.id + '?hard=true', 'DELETE'),
                                  'Team gelöscht',
                                );
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {edit && (
        <div className="modal-backdrop" onClick={() => setEdit(null)}>
          <section className="modal panel" onClick={(e) => e.stopPropagation()}>
            <h2>{teamId ? 'Team bearbeiten' : 'Neues Team'}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await ctx.run(
                    () =>
                      api(
                        teamId ? '/teams/' + teamId : '/teams',
                        teamId ? 'PATCH' : 'POST',
                        teamId ? edit : { ...edit, eventId: ctx.selected },
                      ),
                    'Team gespeichert',
                  )
                )
                  setEdit(null);
              }}
            >
              <label>
                Name
                <input
                  required
                  maxLength={70}
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
              </label>
              <div className="form-grid">
                <label>
                  Kurzname
                  <input
                    maxLength={24}
                    value={edit.shortName}
                    onChange={(e) => setEdit({ ...edit, shortName: e.target.value })}
                  />
                </label>
                <label>
                  Emoji
                  <input
                    maxLength={20}
                    value={edit.emoji}
                    onChange={(e) => setEdit({ ...edit, emoji: e.target.value })}
                  />
                </label>
                <label>
                  Farbe
                  <input
                    type="color"
                    value={edit.color}
                    onChange={(e) => setEdit({ ...edit, color: e.target.value })}
                  />
                </label>
                <label>
                  Reihenfolge
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    value={edit.sortOrder}
                    onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })}
                  />
                </label>
              </div>
              <Upload
                label="Teamlogo"
                value={edit.logoId}
                onChange={(logoId) => setEdit({ ...edit, logoId })}
              />
              <div className="actions">
                <button className="button primary">Speichern</button>
                <button type="button" className="button secondary" onClick={() => setEdit(null)}>
                  Abbrechen
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {correction && (
        <div className="modal-backdrop">
          <section className="panel modal">
            <h2>{correction.name} · Korrektur</h2>
            <p>Aktueller Wert: {correction.count}. Die Korrektur wird mit Zeitstempel gespeichert.</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await ctx.run(
                    () =>
                      api('/teams/' + correction.id + '/correction', 'POST', {
                        delta,
                        note,
                        requestId: uuid(),
                      }),
                    'Korrektur gespeichert',
                  )
                )
                  setCorrection(null);
              }}
            >
              <label>
                Änderung (negativ oder positiv)
                <input
                  type="number"
                  value={delta}
                  min={-correction.count}
                  max="100000"
                  required
                  onChange={(e) => setDelta(Number(e.target.value))}
                />
              </label>
              <label>
                Begründung
                <input required maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="actions">
                <button className="button primary" disabled={delta === 0}>
                  Speichern
                </button>
                <button type="button" className="button secondary" onClick={() => setCorrection(null)}>
                  Abbrechen
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
function EventsAdmin({ ctx }: { ctx: Context }) {
  const [name, setName] = useState(''),
    [clone, setClone] = useState(''),
    [renaming, setRenaming] = useState(''),
    [rename, setRename] = useState('');
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Verwaltung</p>
          <h1>Veranstaltungen</h1>
          <p>Entwürfe vorbereiten, ein Event starten und vergangene Events archivieren.</p>
        </div>
      </div>
      <section className="panel">
        <h2>Neue Veranstaltung</h2>
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await ctx.run(async () => {
                const event = await api<EventRecord>('/events', 'POST', {
                  name,
                  cloneId: clone || undefined,
                });
                ctx.setSelected(event.id);
              }, 'Event erstellt')
            ) {
              setName('');
              setClone('');
            }
          }}
        >
          <label>
            Eventname
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="Sommerfest"
            />
          </label>
          <label>
            Vorlage
            <select value={clone} onChange={(e) => setClone(e.target.value)}>
              <option value="">Keine</option>
              {ctx.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary">
            <Plus size={18} /> Erstellen
          </button>
        </form>
      </section>
      <section className="panel">
        <h2>Alle Veranstaltungen</h2>
        {ctx.events.length === 0 ? (
          <Empty title="Noch keine Veranstaltungen" description="Lege ein neues Event an." />
        ) : (
          ctx.events.map((e) => (
            <div className="event-row" key={e.id}>
              <div className="nav-icon small">
                <CalendarDays size={20} />
              </div>
              <div className="event-info">
                {renaming === e.id ? (
                  <form
                    className="actions"
                    onSubmit={async (ev) => {
                      ev.preventDefault();
                      if (
                        await ctx.run(
                          () => api('/events/' + e.id, 'PATCH', { name: rename }),
                          'Name geändert',
                        )
                      )
                        setRenaming('');
                    }}
                  >
                    <input required value={rename} onChange={(ev) => setRename(ev.target.value)} />
                    <button className="icon-btn">
                      <Check size={16} />
                    </button>
                  </form>
                ) : (
                  <b>{e.name}</b>
                )}
                <small>{new Date(e.createdAt).toLocaleString('de-DE')}</small>
              </div>
              <span className={'pill ' + (e.status === 'active' ? 'active' : '')}>
                {stateLabel(e.status)}
              </span>
              <div className="actions">
                <Link
                  to="/admin/teams"
                  className="button secondary small-button"
                  onClick={() => ctx.setSelected(e.id)}
                >
                  Teams
                </Link>
                {['draft', 'active'].includes(e.status) && (
                  <button
                    className="icon-btn"
                    title="Umbenennen"
                    onClick={() => {
                      setRenaming(e.id);
                      setRename(e.name);
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                )}
                {e.status === 'draft' && (
                  <button
                    className="button primary small-button"
                    onClick={() =>
                      void ctx.run(() => api('/events/' + e.id + '/start', 'POST'), 'Event gestartet')
                    }
                  >
                    Starten
                  </button>
                )}
                {e.status === 'active' && (
                  <button
                    className="button secondary small-button"
                    onClick={() => {
                      if (confirm('Aktive Veranstaltung beenden?'))
                        void ctx.run(() => api('/events/' + e.id + '/end', 'POST'), 'Event beendet');
                    }}
                  >
                    Beenden
                  </button>
                )}
                {['draft', 'ended'].includes(e.status) && (
                  <button
                    className="icon-btn"
                    title="Archivieren"
                    onClick={() => {
                      if (confirm('Event archivieren?'))
                        void ctx.run(
                          () => api('/events/' + e.id + '/archive', 'POST'),
                          'Event archiviert',
                        );
                    }}
                  >
                    <Archive size={18} />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  );
}
function timelinePreview(s: Snapshot): Snapshot {
  if (s.event?.id !== 'preview') return s;
  const start = Date.now() - 3 * 3600000;
  const end = start + 3 * 3600000;
  return {
    ...s,
    event: { ...s.event, startedAt: start, endedAt: end, status: 'ended' },
    shots: s.teams.flatMap((team, j) =>
      Array.from({ length: team.count }, (_, i) => ({
        id: team.id + '-' + i,
        teamId: team.id,
        teamName: team.name,
        timestamp: start + Math.round(((i + 1) / (team.count + 1)) * (end - start) * (1 - j * 0.07)),
        delta: 1,
        requestId: '',
        reverseOf: null,
        note: 'Beispieldaten',
      })),
    ),
  };
}
function DashboardAdmin({ ctx }: { ctx: Context }) {
  const source = ctx.selected ? ctx.snapshot?.dashboard : ctx.global?.dashboard;
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Anzeige</p>
          <h1>Dashboard</h1>
          <p>Layout, Teambegrenzung und automatische Rotation.</p>
        </div>
        <Link className="button secondary" to="/dashboard" target="_blank">
          <ExternalLink size={16} /> Live öffnen
        </Link>
      </div>
      <SettingsScope ctx={ctx} />
      {!ctx.ready || !source ? (
        <p className="muted" role="status">
          Einstellungen werden geladen …
        </p>
      ) : (
        <DashboardForm key={ctx.selected || 'global'} ctx={ctx} source={source} />
      )}
    </>
  );
}
function DashboardForm({ ctx, source }: { ctx: Context; source: DashboardSettings }) {
  const [value, setValue] = useState<DashboardSettings>(() => structuredClone(source));
  useEffect(() => {
    setValue(structuredClone(source));
  }, [ctx.selected, JSON.stringify(source)]);
  const canSave = ctx.ready && !ctx.busy && (!ctx.selected || editable(ctx.snapshot));
  const set = <K extends keyof DashboardSettings>(key: K, v: DashboardSettings[K]) =>
    setValue((old) => ({ ...old, [key]: v }));
  const changeRotation = (i: number, patch: Partial<DashboardSettings['rotation'][number]>) =>
    set(
      'rotation',
      value.rotation.map((r, j) => (i === j ? { ...r, ...patch } : r)),
    );
  const swap = (i: number, j: number) => {
    const a = [...value.rotation];
    [a[i], a[j]] = [a[j], a[i]];
    set('rotation', a);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        void ctx.run(
          () => api(eventPath('/settings', ctx.selected), 'PATCH', value),
          'Dashboard gespeichert',
        );
      }}
    >
      <section className="panel">
        <h2>Darstellung</h2>
        <div className="form-grid">
          <label>
            Layout
            <select
              value={value.layout}
              onChange={(e) => set('layout', e.target.value as DashboardSettings['layout'])}
            >
              <option value="glasses">Vertikale Shotgläser</option>
              <option value="vertical">Vertikale Balken</option>
              <option value="horizontal">Horizontale Balken</option>
              <option value="tiles">Team-Kacheln</option>
            </select>
          </label>
          <label>
            Sortierung der sichtbaren Teams
            <select
              value={value.sort}
              onChange={(e) => set('sort', e.target.value as DashboardSettings['sort'])}
            >
              <option value="manual">Manuelle Reihenfolge</option>
              <option value="count">Erfasster Wert (absteigend)</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label>
            Maximal angezeigte Teams
            <select
              value={value.teamLimit === null ? 'all' : 'limit'}
              onChange={(e) => set('teamLimit', e.target.value === 'all' ? null : 6)}
            >
              <option value="limit">Begrenzt (Top-X)</option>
              <option value="all">Alle Teams</option>
            </select>
          </label>
          {value.teamLimit !== null && (
            <label>
              Anzahl der sichtbaren Teams
              <input
                type="number"
                min="1"
                max="100"
                required
                value={value.teamLimit}
                onChange={(e) => set('teamLimit', Number(e.target.value))}
              />
            </label>
          )}
          <label>
            Zeitzone
            <input value={value.timezone} required onChange={(e) => set('timezone', e.target.value)} />
          </label>
        </div>
        <p className="muted">
          Bei Begrenzung werden die höchsten erfassten Werte ausgewählt. Statistik, Bar und
          Administration bleiben vollständig.
        </p>
        <div className="checks">
          {(['animation', 'progress', 'hideCursor'] as const).map((key, i) => (
            <label className="check-label" key={key}>
              <input type="checkbox" checked={value[key]} onChange={(e) => set(key, e.target.checked)} />
              {['Animation', 'Fortschrittsbalken', 'Mauszeiger ausblenden'][i]}
            </label>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Ansichtstitel & Zeitverlauf</h2>
        <div className="form-grid">
          <label>
            Titel Teamübersicht
            <input
              value={value.teamTitle}
              maxLength={80}
              onChange={(e) => set('teamTitle', e.target.value)}
              placeholder="Leer = ausgeblendet"
            />
          </label>
          <label>
            Titel Zeitverlauf
            <input
              value={value.statisticsTitle}
              maxLength={80}
              onChange={(e) => set('statisticsTitle', e.target.value)}
              placeholder="Leer = ausgeblendet"
            />
          </label>
          <label>
            Linienstärke des Zeitverlaufs: {value.lineWidth} px
            <input
              aria-label="Linienstärke des Zeitverlaufs"
              type="range"
              min="1"
              max="12"
              step=".5"
              value={value.lineWidth}
              onChange={(e) => set('lineWidth', Number(e.target.value))}
            />
          </label>
        </div>
        <p className="muted">
          Leere Titel werden nicht angezeigt. Der Zeitverlauf bleibt unabhängig von der Teambegrenzung
          und zeigt die Zeit der tatsächlichen Höchstwerte.
        </p>
      </section>
      <section className="panel">
        <h2>Ansichtswechsel</h2>
        {value.rotation.map((r, i) => (
          <div className="rotation-row" key={r.view}>
            <label className="check-label">
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => changeRotation(i, { enabled: e.target.checked })}
              />
              {{ teams: 'Teamübersicht', statistics: 'Statistik', summary: 'Eventübersicht' }[r.view]}
            </label>
            <label>
              Dauer (Sek.)
              <input
                type="number"
                min="5"
                max="600"
                value={r.seconds}
                onChange={(e) => changeRotation(i, { seconds: Number(e.target.value) })}
              />
            </label>
            <button
              type="button"
              className="icon-btn"
              disabled={i === 0}
              onClick={() => swap(i, i - 1)}
              title="Nach oben"
            >
              <ArrowUp size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={i === 2}
              onClick={() => swap(i, i + 1)}
              title="Nach unten"
            >
              <ArrowDown size={18} />
            </button>
          </div>
        ))}
      </section>
      {
        <section className="panel preview-panel">
          <h2>Vorschau {ctx.preview.event?.id === 'preview' ? '(Beispieldaten)' : ''}</h2>
          <div className="admin-chart-preview">
            <TeamChart snapshot={{ ...ctx.preview, dashboard: value }} />
          </div>
          <h2>Zeitverlauf-Vorschau {ctx.preview.event?.id === 'preview' ? '(Beispieldaten)' : ''}</h2>
          <div className="admin-chart-preview">
            <StatsChart snapshot={{ ...timelinePreview(ctx.preview), dashboard: value }} />
          </div>
        </section>
      }
      <div className="actions">
        <button className="button primary" disabled={!canSave}>
          Einstellungen speichern
        </button>
        <ResetSettingsButton
          ctx={ctx}
          kind="dashboard"
          disabled={!canSave}
          onReset={(next) => setValue(next as DashboardSettings)}
        />
      </div>
    </form>
  );
}
function BrandingAdmin({ ctx }: { ctx: Context }) {
  const source = ctx.selected ? ctx.snapshot?.branding : ctx.global?.branding;
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Erscheinungsbild</p>
          <h1>Custom Branding</h1>
          <p>Gestalte die Live-Anzeige ohne Neustart oder erneuten Build.</p>
        </div>
      </div>
      <SettingsScope ctx={ctx} />
      {!ctx.ready || !source ? (
        <p className="muted" role="status">
          Einstellungen werden geladen …
        </p>
      ) : (
        <BrandingForm key={ctx.selected || 'global'} ctx={ctx} source={source} />
      )}
    </>
  );
}
function BrandingForm({ ctx, source }: { ctx: Context; source: Branding }) {
  const [value, setValue] = useState<Branding>(() => structuredClone(source));
  useEffect(() => {
    setValue(structuredClone(source));
  }, [ctx.selected, JSON.stringify(source)]);
  const set = <K extends keyof Branding>(key: K, v: Branding[K]) =>
    setValue((old) => ({ ...old, [key]: v }));
  const canSave = ctx.ready && !ctx.busy && (!ctx.selected || editable(ctx.snapshot));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        void ctx.run(
          () => api(eventPath('/branding', ctx.selected), 'PATCH', value),
          'Branding gespeichert',
        );
      }}
    >
      <section className="panel">
        <h2>Identität</h2>
        <div className="form-grid">
          <label>
            Anwendungsname
            <input
              required
              maxLength={60}
              value={value.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </label>
          <label>
            Untertitel
            <input
              maxLength={100}
              value={value.subtitle}
              onChange={(e) => set('subtitle', e.target.value)}
            />
          </label>
          <label>
            Footer-Text
            <input
              value={value.footer}
              maxLength={140}
              onChange={(e) => set('footer', e.target.value)}
            />
          </label>
          <label>
            Schrift
            <select value={value.font} onChange={(e) => set('font', e.target.value as Branding['font'])}>
              <option value="system">System (Sans)</option>
              <option value="rounded">Rounded</option>
              <option value="mono">Monospace</option>
            </select>
          </label>
        </div>
        <div className="form-grid">
          <Upload label="Logo" value={value.logoId} onChange={(v) => set('logoId', v)} />
          <Upload
            label="Hintergrundbild"
            value={value.backgroundId}
            onChange={(v) => set('backgroundId', v)}
          />
          <Upload label="Favicon" value={value.faviconId} onChange={(v) => set('faviconId', v)} />
        </div>
      </section>
      <section className="panel">
        <h2>Hintergrundbild & Bildschirmrahmen</h2>
        <div className="form-grid">
          <label>
            Bildtransparenz: {value.backgroundTransparency} %
            <input
              aria-label="Bildtransparenz"
              type="range"
              min="0"
              max="100"
              step="1"
              value={value.backgroundTransparency}
              onChange={(e) => set('backgroundTransparency', Number(e.target.value))}
            />
            <small>0 % = deckend, 100 % = unsichtbar</small>
          </label>
          <label>
            Bildausrichtung
            <select
              value={value.backgroundFit}
              onChange={(e) => set('backgroundFit', e.target.value as Branding['backgroundFit'])}
            >
              <option value="cover">Ausfüllen (ggf. zuschneiden)</option>
              <option value="contain">Einpassen (unbeschnitten)</option>
              <option value="fill">Strecken</option>
            </select>
          </label>
          <label>
            Bildebene
            <select
              value={value.backgroundLayer}
              onChange={(e) => set('backgroundLayer', e.target.value as Branding['backgroundLayer'])}
            >
              <option value="background">Hintergrund</option>
              <option value="frame">Vordergrund-Rahmen</option>
            </select>
          </label>
          {value.backgroundLayer === 'frame' && (
            <label>
              Innenabstand des Rahmens: {value.frameInset} %
              <input
                aria-label="Innenabstand des Rahmens"
                type="range"
                min="0"
                max="20"
                value={value.frameInset}
                onChange={(e) => set('frameInset', Number(e.target.value))}
              />
            </label>
          )}
        </div>
        <p className="muted">
          Für einen Rahmen ein PNG oder WebP mit transparentem Innenbereich verwenden, Bildebene
          „Vordergrund-Rahmen“ wählen und die Bildtransparenz auf 0 % setzen. Der Innenabstand schützt
          den Inhalt vor den Rändern.
        </p>
      </section>
      <section className="panel">
        <h2>Farben & Effekte</h2>
        <div className="colors-grid">
          {(['primary', 'secondary', 'accent', 'background', 'text'] as const).map((key, i) => (
            <label key={key}>
              {['Primär', 'Sekundär', 'Akzent', 'Hintergrund', 'Text'][i]}
              <input type="color" value={value[key]} onChange={(e) => set(key, e.target.value)} />
              <small>{value[key]}</small>
            </label>
          ))}
        </div>
        <div className="form-grid">
          <label>
            Neon-Intensität: {value.glow}%
            <input
              type="range"
              min="0"
              max="100"
              value={value.glow}
              onChange={(e) => set('glow', Number(e.target.value))}
            />
          </label>
          <label>
            Glasfüllung: {value.opacity}%
            <input
              type="range"
              min="10"
              max="100"
              value={value.opacity}
              onChange={(e) => set('opacity', Number(e.target.value))}
            />
          </label>
        </div>
        <div className="checks">
          {(['showClock', 'showName', 'showLogo', 'reflections'] as const).map((k, i) => (
            <label className="check-label" key={k}>
              <input type="checkbox" checked={value[k]} onChange={(e) => set(k, e.target.checked)} />
              {['Uhrzeit anzeigen', 'Anwendungsname anzeigen', 'Logo anzeigen', 'Glasreflexionen'][i]}
            </label>
          ))}
        </div>
      </section>
      <section className="panel preview-panel">
        <h2>Live-Vorschau {ctx.preview.event?.id === 'preview' ? '(Beispieldaten)' : ''}</h2>
        <div
          className="branding-preview"
          style={
            {
              background: value.background,
              color: value.text,
              fontFamily:
                value.font === 'mono'
                  ? 'ui-monospace, monospace'
                  : value.font === 'rounded'
                    ? 'ui-rounded, system-ui, sans-serif'
                    : 'system-ui, sans-serif',
              '--fg': value.text,
              '--bg': value.background,
              '--primary': value.primary,
              '--secondary': value.secondary,
              '--accent': value.accent,
            } as React.CSSProperties
          }
        >
          <DisplayArtwork branding={value} />
          <div className="display-safe-area" style={{ inset: artworkInset(value) }}>
            <div className="branding-preview-content">
              <Brand branding={value} />
              <div className="admin-chart-preview">
                <TeamChart snapshot={{ ...ctx.preview, branding: value }} />
              </div>
              {value.footer && <small>{value.footer}</small>}
            </div>
          </div>
        </div>
      </section>
      <div className="actions">
        <button className="button primary" disabled={!canSave}>
          Branding speichern
        </button>
        <ResetSettingsButton
          ctx={ctx}
          kind="branding"
          disabled={!canSave}
          onReset={(next) => setValue(next as Branding)}
        />
      </div>
    </form>
  );
}
function HistoryAdmin({ ctx }: { ctx: Context }) {
  const [shots, setShots] = useState<Shot[]>([]),
    [filter, setFilter] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    setFilter('');
  }, [ctx.selected]);
  useEffect(() => {
    if (ctx.selected)
      void api<Shot[]>(eventPath('/history', ctx.selected))
        .then(setShots)
        .catch((e) => setError(message(e)));
    else setShots([]);
  }, [ctx.selected, ctx.snapshot?.revision]);
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Daten</p>
          <h1>Erfassungsverlauf</h1>
          <p>Nachvollziehbare Buchungen und Korrekturen.</p>
        </div>
        <div className="actions">
          <button
            className="button secondary"
            disabled={!ctx.selected}
            onClick={() => void ctx.run(() => download(eventPath('/export?format=csv', ctx.selected)))}
          >
            <Download size={16} /> CSV
          </button>
          <button
            className="button secondary"
            disabled={!ctx.selected}
            onClick={() => void ctx.run(() => download(eventPath('/export?format=json', ctx.selected)))}
          >
            <Download size={16} /> JSON
          </button>
        </div>
      </div>
      <EventSelect ctx={ctx} />
      {error && <Alert>{error}</Alert>}
      <section className="panel">
        <label>
          Teamfilter
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Alle Teams</option>
            {ctx.snapshot?.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Zeit</th>
                <th>Team</th>
                <th>Änderung</th>
                <th>Notiz</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {[...shots]
                .reverse()
                .filter((s) => !filter || s.teamId === filter)
                .map((s) => (
                  <tr key={s.id}>
                    <td>
                      {new Date(s.timestamp).toLocaleString('de-DE', {
                        timeZone: ctx.snapshot?.dashboard.timezone,
                      })}
                    </td>
                    <td>{s.teamName}</td>
                    <td>
                      {s.delta > 0 ? '+' : ''}
                      {s.delta}
                    </td>
                    <td>{s.note || '—'}</td>
                    <td>
                      <button
                        className="button secondary small-button"
                        disabled={
                          ctx.snapshot?.event?.status !== 'active' ||
                          shots.some((x) => x.reverseOf === s.id)
                        }
                        onClick={() => {
                          if (confirm('Buchung durch Gegenbuchung korrigieren?'))
                            void ctx.run(
                              () => api('/shots/' + s.id + '/reverse', 'POST', { requestId: uuid() }),
                              'Korrektur gespeichert',
                            );
                        }}
                      >
                        Korrigieren
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!shots.length && <p className="muted">Noch keine Einträge.</p>}
        </div>
      </section>
    </>
  );
}
function SecurityAdmin({ ctx }: { ctx: Context }) {
  const [current, setCurrent] = useState(''),
    [password, setPassword] = useState(''),
    [pin, setPin] = useState('');
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Zugriff</p>
          <h1>Sicherheit</h1>
        </div>
      </div>
      <section className="panel">
        <h2>Zugangsdaten ändern</h2>
        <p>Andere aktive Sitzungen werden abgemeldet. Leere Felder bleiben unverändert.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await ctx.run(
                () =>
                  api('/auth/security', 'PATCH', {
                    current,
                    password: password || undefined,
                    pin: pin || undefined,
                  }),
                'Zugangsdaten geändert',
              )
            ) {
              setCurrent('');
              setPassword('');
              setPin('');
            }
          }}
        >
          <label>
            Aktuelles Admin-Passwort
            <input
              required
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label>
            Neues Admin-Passwort (mind. 12 Zeichen)
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              minLength={12}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label>
            Neue Bar-PIN (6–12 Ziffern)
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{6,12}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </label>
          <button className="button primary" disabled={!password && !pin}>
            Speichern
          </button>
        </form>
      </section>
    </>
  );
}
function BackupAdmin({ ctx }: { ctx: Context }) {
  const [info, setInfo] = useState<{
      autoBackup: boolean;
      files: { name: string; size: number }[];
    } | null>(null),
    [file, setFile] = useState<File | null>(null),
    [confirmed, setConfirmed] = useState(false);
  const load = () => api<NonNullable<typeof info>>('/backup').then(setInfo);
  useEffect(() => {
    void load().catch((e) => console.error(e));
  }, []);
  return (
    <>
      <div className="heading-row">
        <div>
          <p className="eyebrow">Daten</p>
          <h1>Datensicherung</h1>
          <p>SQLite-Datenbank und Bilder gemeinsam sichern.</p>
        </div>
      </div>
      <section className="panel">
        <h2>Backup erstellen</h2>
        <p>Enthält auch Zugangsdaten-Hashes. Bewahre Sicherungen geschützt auf.</p>
        <button
          className="button primary"
          onClick={() => void ctx.run(() => download('/backup/download', 'POST'), 'Backup erstellt')}
        >
          <Download size={18} /> ZIP herunterladen
        </button>
        <label className="check-label">
          <input
            type="checkbox"
            checked={!!info?.autoBackup}
            onChange={(e) => {
              const enabled = e.target.checked;
              void ctx.run(async () => {
                await api('/backup', 'PATCH', { enabled });
                await load();
              }, 'Backup-Einstellung gespeichert');
            }}
          />{' '}
          Tägliche automatische Sicherung (7 Dateien)
        </label>
        {info?.files.map((f) => (
          <div key={f.name} className="event-row">
            <span>
              {f.name} · {Math.round(f.size / 1024)} KB
            </span>
            <button
              className="button secondary small-button"
              onClick={() => void ctx.run(() => download('/backup/files/' + f.name))}
            >
              Download
            </button>
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>Backup wiederherstellen</h2>
        <Alert>
          Die aktuellen Daten und Bilder werden ersetzt. Alle Sitzungen werden beendet. Lege vorher ein
          neues Backup an.
        </Alert>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file || !confirmed || !confirm('Aktuelle Daten unwiderruflich durch Backup ersetzen?'))
              return;
            const form = new FormData();
            form.append('file', file);
            form.append('confirm', 'RESTORE');
            if (await ctx.run(() => api('/backup/restore', 'POST', form), 'Backup wiederhergestellt'))
              await useApp.getState().loadAuth();
          }}
        >
          <label>
            ShotDuell-Backup (.zip)
            <input
              type="file"
              accept=".zip,application/zip"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{' '}
            Ich möchte die vorhandenen Daten ersetzen.
          </label>
          <button className="button danger-button" disabled={!file || !confirmed}>
            Wiederherstellen
          </button>
        </form>
      </section>
    </>
  );
}
export function Admin() {
  const auth = useApp((s) => s.auth),
    active = useApp((s) => s.snapshot),
    location = useLocation();
  const section = location.pathname.split('/')[2] ?? '';
  const settingsSection = section === 'branding' || section === 'dashboard' ? section : null;
  const [events, setEvents] = useState<EventRecord[]>([]),
    [managementSelected, setManagementSelected] = useState(''),
    [settingsSelected, setSettingsSelected] = useState<
      Partial<Record<'branding' | 'dashboard', string>>
    >({}),
    [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [global, setGlobal] = useState<Global | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  // Undefined means "follow the active event". An explicit empty string is
  // the global standard, remembered independently per settings page until reload.
  const selected = settingsSection
    ? (settingsSelected[settingsSection] ?? active?.event?.id ?? '')
    : managementSelected;
  const setSelected = (id: string) => {
    if (settingsSection) {
      setSettingsSelected((old) => ({ ...old, [settingsSection]: id }));
      setNotice('');
      setError('');
    } else setManagementSelected(id);
  };
  const selectionRef = useRef(selected);
  selectionRef.current = selected;
  const reloadSequence = useRef(0);
  const reload = async () => {
    const n = ++reloadSequence.current;
    const target = selectionRef.current;
    const [list, settings, eventSnapshot] = await Promise.all([
      api<EventRecord[]>('/events'),
      api<Global>('/settings/global'),
      target ? api<Snapshot>(eventPath('/snapshot', target)) : Promise.resolve(null),
    ]);
    if (n !== reloadSequence.current || target !== selectionRef.current) return;
    setEvents(list);
    setGlobal(settings);
    setSnapshot(eventSnapshot);
  };
  useEffect(() => {
    if (auth?.role === 'admin') void reload().catch((e) => setError(message(e)));
  }, [auth?.role, selected, active?.revision]);
  useEffect(() => {
    if (!settingsSection && !managementSelected && active?.event) setManagementSelected(active.event.id);
  }, [location.pathname, active?.event?.id]);
  if (!auth) return <main className="center-screen">Anmeldung wird geprüft …</main>;
  if (auth.role !== 'admin') return <Navigate to="/admin/login" replace />;
  const run = async (fn: () => Promise<unknown>, success = ''): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      await useApp.getState().refresh();
      await reload().catch(() => {});
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const selectedSnapshot =
    selected && active?.event?.id === selected
      ? active
      : snapshot?.event?.id === selected
        ? snapshot
        : null;
  const ctx: Context = {
    events,
    activeEvent: active?.event ?? null,
    ready: active !== null && global !== null,
    busy,
    selected,
    setSelected,
    snapshot: selectedSnapshot,
    preview: selectedSnapshot?.teams.some((t) => t.active)
      ? selectedSnapshot
      : !selected && active?.event && active.teams.some((t) => t.active)
        ? active
        : demoPreview,
    global,
    reload,
    run,
  };
  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <Brand branding={active?.branding ?? defaultBranding} compact />
        <nav>
          {nav.map(({ to, name, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/admin'} aria-label={name}>
              <Icon size={19} />
              <span>{name}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/">← Startseite</Link>
          <button
            className="button secondary"
            onClick={() =>
              void run(async () => {
                await api('/auth/logout', 'POST');
                useApp.getState().setAuth({ role: null, csrf: null, setupRequired: false });
              })
            }
          >
            <LogOut size={17} /> Abmelden
          </button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-header">
          <span>Administration</span>
          <Status />
        </header>
        <div className="admin-content">
          {error && (
            <div className="sticky-feedback">
              <Alert>{error}</Alert>
            </div>
          )}
          {notice && (
            <div className="success" role="status">
              <Check size={17} />
              {notice}
            </div>
          )}
          {busy && (
            <div className="muted" role="status">
              Bitte warten …
            </div>
          )}
          {section === 'teams' ? (
            <TeamAdmin ctx={ctx} />
          ) : section === 'events' ? (
            <EventsAdmin ctx={ctx} />
          ) : section === 'dashboard' ? (
            <DashboardAdmin key={selected || 'global'} ctx={ctx} />
          ) : section === 'branding' ? (
            <BrandingAdmin key={selected || 'global'} ctx={ctx} />
          ) : section === 'history' ? (
            <HistoryAdmin ctx={ctx} />
          ) : section === 'security' ? (
            <SecurityAdmin ctx={ctx} />
          ) : section === 'backup' ? (
            <BackupAdmin ctx={ctx} />
          ) : (
            <>
              <div className="heading-row">
                <div>
                  <p className="eyebrow">Kontrollzentrum</p>
                  <h1>Übersicht</h1>
                  <p>{active?.event?.name ?? 'Kein aktives Event'}</p>
                </div>
                <Link to="/admin/events" className="button primary">
                  <Plus size={18} /> Event verwalten
                </Link>
              </div>
              {active && <Summary snapshot={active} />}
              <div className="nav-grid">
                {nav.slice(1).map(({ to, name, icon: Icon }) => (
                  <Link className="nav-card" key={to} to={to}>
                    <div className="nav-icon">
                      <Icon size={24} />
                    </div>
                    <h2>{name}</h2>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
