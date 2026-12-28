import { randomUUID } from 'node:crypto';
import { db, getConfig, changed, setConfig } from '../database/db.ts';
import { defaultBranding, defaultDashboard, brandingSchema, dashboardSchema } from '@shotduell/shared';
import type {
  EventRecord,
  Team,
  Shot,
  Snapshot,
  TeamInput,
  Branding,
  DashboardSettings,
} from '@shotduell/shared';
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function assert(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new HttpError(status, message);
}
const eventSql =
  'SELECT id,name,status,created_at createdAt,started_at startedAt,ended_at endedAt FROM events';
export const listEvents = () =>
  db.prepare(eventSql + ' ORDER BY created_at DESC').all() as EventRecord[];
export const getEvent = (id: string) =>
  db.prepare(eventSql + ' WHERE id=?').get(id) as EventRecord | undefined;
export const activeEvent = () =>
  db.prepare(eventSql + " WHERE status='active'").get() as EventRecord | undefined;
export function listTeams(eventId: string): Team[] {
  const rows = db
    .prepare(
      `SELECT t.id,t.event_id eventId,t.name,t.short_name shortName,t.color,t.emoji,t.logo_id logoId,t.sort_order sortOrder,t.active,COALESCE(SUM(s.delta),0) count FROM teams t LEFT JOIN shots s ON s.team_id=t.id WHERE t.event_id=? GROUP BY t.id ORDER BY t.sort_order,t.id`,
    )
    .all(eventId) as Team[];
  return rows.map((t) => ({ ...t, active: Boolean(t.active) }));
}
export function getShots(eventId: string, privateFields = false): Shot[] {
  const rows = db
    .prepare(
      `SELECT s.id,s.team_id teamId,t.name teamName,s.timestamp,s.delta,s.request_id requestId,s.reverse_of reverseOf,s.session_id sessionId,s.note FROM shots s JOIN teams t ON t.id=s.team_id WHERE t.event_id=? ORDER BY s.timestamp,s.rowid`,
    )
    .all(eventId) as Shot[];
  return privateFields
    ? rows
    : rows.map(({ sessionId, requestId, note, ...s }) => ({ ...s, requestId: '', note: '' }));
}
export function snapshot(eventId?: string, privateFields = false): Snapshot {
  const event = eventId ? getEvent(eventId) : activeEvent();
  if (eventId) assert(event, 'Veranstaltung nicht gefunden', 404);
  const row = event
    ? (db.prepare('SELECT branding,dashboard FROM events WHERE id=?').get(event.id) as {
        branding: string | null;
        dashboard: string | null;
      })
    : null;
  return {
    event: event ?? null,
    teams: event ? listTeams(event.id) : [],
    shots: event ? getShots(event.id, privateFields) : [],
    branding: row?.branding
      ? brandingSchema.parse(JSON.parse(row.branding))
      : brandingSchema.parse(getConfig('branding') ?? defaultBranding),
    dashboard: row?.dashboard
      ? dashboardSchema.parse(JSON.parse(row.dashboard))
      : dashboardSchema.parse(getConfig('dashboard') ?? defaultDashboard),
    revision: getConfig<number>('revision') ?? 0,
  };
}
export function checkMedia(id: string | null) {
  if (id) assert(db.prepare('SELECT id FROM media WHERE id=?').get(id), 'Bild nicht gefunden', 404);
}
export function createEvent(name: string, cloneId?: string) {
  const id = randomUUID();
  db.transaction(() => {
    const source = cloneId
      ? (db.prepare('SELECT * FROM events WHERE id=?').get(cloneId) as
          { branding: string | null; dashboard: string | null } | undefined)
      : undefined;
    if (cloneId) assert(source, 'Vorlage nicht gefunden', 404);
    db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?)').run(
      id,
      name,
      'draft',
      Date.now(),
      null,
      null,
      cloneId ? JSON.stringify(snapshot(cloneId).branding) : null,
      cloneId ? JSON.stringify(snapshot(cloneId).dashboard) : null,
    );
    if (cloneId) for (const t of listTeams(cloneId).filter((t) => t.active)) insertTeam(id, t);
  })();
  return getEvent(id)!;
}
export function eventAction(id: string, action: string) {
  return db.transaction(() => {
    const e = getEvent(id);
    assert(e, 'Veranstaltung nicht gefunden', 404);
    if (action === 'start') {
      assert(e.status === 'draft', 'Nur Entwürfe können gestartet werden');
      assert(!activeEvent(), 'Zuerst das aktive Event beenden', 409);
      db.prepare("UPDATE events SET status='active',started_at=? WHERE id=?").run(Date.now(), id);
    } else if (action === 'end') {
      assert(e.status === 'active', 'Event ist nicht aktiv');
      const state = snapshot(id);
      db.prepare("UPDATE events SET status='ended',ended_at=?,branding=?,dashboard=? WHERE id=?").run(
        Date.now(),
        JSON.stringify(state.branding),
        JSON.stringify(state.dashboard),
        id,
      );
    } else if (action === 'archive') {
      assert(e.status === 'ended' || e.status === 'draft', 'Aktives Event zuerst beenden');
      db.prepare("UPDATE events SET status='archived' WHERE id=?").run(id);
    } else throw new HttpError(400, 'Unbekannte Aktion');
    return getEvent(id)!;
  })();
}
export function insertTeam(eventId: string, t: TeamInput, id: string = randomUUID()) {
  const event = getEvent(eventId);
  assert(event, 'Event nicht gefunden', 404);
  assert(['active', 'draft'].includes(event.status), 'Event ist abgeschlossen');
  checkMedia(t.logoId);
  db.prepare('INSERT INTO teams VALUES(?,?,?,?,?,?,?,?,1)').run(
    id,
    eventId,
    t.name,
    t.shortName,
    t.color,
    t.emoji,
    t.logoId,
    t.sortOrder,
  );
  return listTeams(eventId).find((x) => x.id === id)!;
}
// A bar session may create a team only for the current active event. The
// client UUID doubles as the team ID to make retrying an uncertain request safe.
export function insertBarTeam(
  eventId: string,
  t: Pick<TeamInput, 'name' | 'shortName' | 'color' | 'emoji'>,
  requestId: string,
) {
  return db.transaction(() => {
    assert(activeEvent()?.id === eventId, 'Das ausgewählte Event ist nicht mehr aktiv', 409);
    const teams = listTeams(eventId);
    const existing = teams.find((team) => team.id === requestId);
    if (existing) {
      assert(
        existing.name === t.name &&
          existing.shortName === t.shortName &&
          existing.color === t.color &&
          existing.emoji === t.emoji,
        'Anfrage-ID bereits verwendet',
        409,
      );
      return { team: existing, duplicate: true };
    }
    assert(
      !db.prepare('SELECT id FROM teams WHERE id=?').get(requestId),
      'Anfrage-ID bereits verwendet',
      409,
    );
    const sortOrder = Math.min(
      10000,
      teams.reduce((max, team) => Math.max(max, team.sortOrder), -1) + 1,
    );
    return { team: insertTeam(eventId, { ...t, logoId: null, sortOrder }, requestId), duplicate: false };
  })();
}
export function findTeam(id: string) {
  const row = db.prepare('SELECT event_id eventId FROM teams WHERE id=?').get(id) as
    { eventId: string } | undefined;
  assert(row, 'Team nicht gefunden', 404);
  return listTeams(row.eventId).find((t) => t.id === id)!;
}
export function updateTeam(id: string, t: TeamInput) {
  const old = findTeam(id);
  assert(['active', 'draft'].includes(getEvent(old.eventId)!.status), 'Event ist abgeschlossen');
  checkMedia(t.logoId);
  db.prepare(
    'UPDATE teams SET name=?,short_name=?,color=?,emoji=?,logo_id=?,sort_order=? WHERE id=?',
  ).run(t.name, t.shortName, t.color, t.emoji, t.logoId, t.sortOrder, id);
  return findTeam(id);
}
export function archiveTeam(id: string, hard = false) {
  const t = findTeam(id);
  assert(['active', 'draft'].includes(getEvent(t.eventId)!.status), 'Event ist abgeschlossen');
  if (hard) {
    assert(
      !db.prepare('SELECT 1 FROM shots WHERE team_id=? LIMIT 1').get(id),
      'Team mit Historie kann nur archiviert werden',
      409,
    );
    db.prepare('DELETE FROM teams WHERE id=?').run(id);
  } else db.prepare('UPDATE teams SET active=0 WHERE id=?').run(id);
}
export function reactivate(id: string) {
  const t = findTeam(id);
  assert(['active', 'draft'].includes(getEvent(t.eventId)!.status), 'Event ist abgeschlossen');
  db.prepare('UPDATE teams SET active=1 WHERE id=?').run(id);
}
type Mutation = {
  teamId: string;
  delta: number;
  requestId: string;
  sessionId: string;
  note?: string;
  reverseOf?: string;
  admin?: boolean;
};
export function recordShot(input: Mutation) {
  return db.transaction(() => {
    const old = db
      .prepare(
        'SELECT id,team_id teamId,delta,session_id sessionId,reverse_of reverseOf FROM shots WHERE request_id=?',
      )
      .get(input.requestId) as
      | { id: string; teamId: string; delta: number; sessionId: string; reverseOf: string | null }
      | undefined;
    if (old) {
      assert(
        old.teamId === input.teamId &&
          old.delta === input.delta &&
          old.sessionId === input.sessionId &&
          old.reverseOf === (input.reverseOf ?? null),
        'Anfrage-ID bereits verwendet',
        409,
      );
      return { id: old.id, duplicate: true };
    }
    const t = findTeam(input.teamId),
      e = getEvent(t.eventId)!;
    assert(e.status === 'active', 'Kein aktives Event für dieses Team', 409);
    assert(t.active || input.admin, 'Team ist archiviert', 409);
    assert(
      Number.isSafeInteger(input.delta) && input.delta !== 0 && Math.abs(input.delta) <= 100000,
      'Ungültige Änderung',
    );
    assert(t.count + input.delta >= 0, 'Zähler darf nicht negativ werden', 409);
    const id = randomUUID();
    db.prepare('INSERT INTO shots VALUES(?,?,?,?,?,?,?,?)').run(
      id,
      t.id,
      Date.now(),
      input.delta,
      input.requestId,
      input.sessionId,
      input.reverseOf ?? null,
      input.note ?? '',
    );
    return { id, duplicate: false };
  })();
}
export function reverseShot(id: string, requestId: string, sessionId: string, admin: boolean) {
  return db.transaction(() => {
    const row = db
      .prepare(
        'SELECT id,team_id teamId,delta,timestamp,session_id sessionId,reverse_of reverseOf FROM shots WHERE id=?',
      )
      .get(id) as
      | {
          id: string;
          teamId: string;
          delta: number;
          timestamp: number;
          sessionId: string;
          reverseOf: string | null;
        }
      | undefined;
    assert(row, 'Erfassung nicht gefunden', 404);
    assert(
      admin ||
        (row.sessionId === sessionId &&
          Date.now() - row.timestamp <= 120000 &&
          row.delta === 1 &&
          !row.reverseOf),
      'Nur eigene Erfassungen der letzten 2 Minuten können rückgängig gemacht werden',
      403,
    );
    const reversed = db.prepare('SELECT request_id requestId FROM shots WHERE reverse_of=?').get(id) as
      { requestId: string } | undefined;
    assert(!reversed || reversed.requestId === requestId, 'Bereits korrigiert', 409);
    return recordShot({
      teamId: row.teamId,
      delta: -row.delta,
      requestId,
      sessionId,
      reverseOf: id,
      admin,
      note: 'Rückgängig',
    });
  })();
}
export function saveSettings(
  kind: 'branding' | 'dashboard',
  value: Branding | DashboardSettings,
  eventId?: string,
) {
  if (kind === 'branding') {
    const b = value as Branding;
    [b.logoId, b.backgroundId, b.faviconId].forEach(checkMedia);
  }
  if (eventId) {
    const e = getEvent(eventId);
    assert(e, 'Event nicht gefunden', 404);
    assert(['draft', 'active'].includes(e.status), 'Event ist abgeschlossen');
    db.prepare(`UPDATE events SET ${kind}=? WHERE id=?`).run(JSON.stringify(value), eventId);
  } else setConfig(kind, value);
}
export function resetSettings(kind: 'branding' | 'dashboard', eventId: string) {
  const e = getEvent(eventId);
  assert(e && ['draft', 'active'].includes(e.status), 'Event nicht bearbeitbar', 409);
  const value =
    kind === 'branding'
      ? brandingSchema.parse(getConfig('branding') ?? defaultBranding)
      : dashboardSchema.parse(getConfig('dashboard') ?? defaultDashboard);
  db.prepare(`UPDATE events SET ${kind}=NULL WHERE id=?`).run(eventId);
  return value;
}
export function audit(role: string, action: string, target: string) {
  db.prepare('INSERT INTO audit(timestamp,role,action,target) VALUES(?,?,?,?)').run(
    Date.now(),
    role,
    action,
    target,
  );
  return changed();
}
