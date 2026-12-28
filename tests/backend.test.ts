import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { io as connectSocket } from 'socket.io-client';
import type { Server as SocketServer } from 'socket.io';
import type { AddressInfo } from 'node:net';
import { defaultDashboard, defaultBranding } from '../packages/shared/src/index.ts';
const root = mkdtempSync(resolve(process.cwd(), 'test-db-'));
process.env.DATA_DIR = root;
let live: SocketServer;
let server: Server,
  base: string,
  adminCookie = '',
  adminCsrf = '',
  barCookie = '',
  barCsrf = '',
  eventId = '',
  teamId = '',
  shotId = '',
  requestId = '';
let closeDb: () => void;
async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  role?: 'admin' | 'bar',
  csrf = true,
) {
  const headers: Record<string, string> = {};
  if (role) headers.Cookie = role === 'admin' ? adminCookie : barCookie;
  if (role && csrf) headers['X-CSRF-Token'] = role === 'admin' ? adminCsrf : barCsrf;
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const response = await fetch(base + '/api/v1' + path, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
  };
}
beforeAll(async () => {
  const { createLiveServer } = await import('../apps/backend/src/live.ts');
  const database = await import('../apps/backend/src/database/db.ts');
  closeDb = () => database.db.close();
  const instance = createLiveServer();
  server = instance.http;
  live = instance.io;
  await new Promise<void>((res) => {
    server.listen(0, '127.0.0.1', res);
  });
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const setup = await request('/auth/setup', 'POST', {
    token: database.getConfig('setupToken'),
    password: 'Ein-sicheres-Testpasswort',
    pin: '654321',
  });
  expect(setup.status).toBe(200);
  adminCookie = setup.cookie;
  adminCsrf = setup.body.csrf;
  const bar = await request('/auth/bar', 'POST', { secret: '654321' });
  expect(bar.status).toBe(200);
  barCookie = bar.cookie;
  barCsrf = bar.body.csrf;
});
afterAll(async () => {
  if (live) await new Promise<void>((res) => live.close(() => res()));
  else if (server) await new Promise<void>((res) => server.close(() => res()));
  closeDb?.();
  rmSync(root, { recursive: true, force: true });
});
describe.sequential('API / Datenbank', () => {
  it('prüft Rollen und CSRF', async () => {
    expect((await request('/events', 'POST', { name: 'X' })).status).toBe(401);
    expect((await request('/events', 'POST', { name: 'X' }, 'bar')).status).toBe(403);
    expect((await request('/events', 'POST', { name: 'X' }, 'admin', false)).status).toBe(403);
  });
  it('liefert alte globale und Event-Konfigurationen mit neuen Defaults, ohne Zugangsdaten zu ändern', async () => {
    const { db, setConfig, getConfig } = await import('../apps/backend/src/database/db.ts');
    const { showName, backgroundTransparency, backgroundFit, backgroundLayer, frameInset, ...oldBrand } =
      defaultBranding;
    const { teamTitle, statisticsTitle, lineWidth, ...oldDashboard } = defaultDashboard;
    const adminHash = getConfig('adminHash'),
      barHash = getConfig('barHash');
    setConfig('branding', { ...oldBrand, name: 'Bestehendes Branding', showLogo: false, glow: 23 });
    setConfig('dashboard', { ...oldDashboard, teamLimit: 4 });
    const global = await request('/settings/global', 'GET', undefined, 'admin');
    expect(global.body.branding).toMatchObject({
      name: 'Bestehendes Branding',
      showLogo: false,
      showName: true,
      backgroundTransparency: 80,
      glow: 23,
    });
    expect(global.body.dashboard).toMatchObject({
      teamLimit: 4,
      lineWidth: 3,
      teamTitle: 'Teamübersicht',
    });
    const draft = await request('/events', 'POST', { name: 'Alte Veranstaltung' }, 'admin');
    db.prepare('UPDATE events SET branding=?,dashboard=? WHERE id=?').run(
      JSON.stringify({ ...oldBrand, name: 'Altes Event', opacity: 65 }),
      JSON.stringify({ ...oldDashboard, layout: 'tiles', teamLimit: 3 }),
      draft.body.id,
    );
    const oldEvent = await request('/snapshot?eventId=' + draft.body.id, 'GET', undefined, 'admin');
    expect(oldEvent.status).toBe(200);
    expect(oldEvent.body.branding).toMatchObject({
      name: 'Altes Event',
      opacity: 65,
      showName: true,
      backgroundLayer: 'background',
    });
    expect(oldEvent.body.dashboard).toMatchObject({
      layout: 'tiles',
      teamLimit: 3,
      statisticsTitle: 'Zeitverlauf',
    });
    expect(getConfig('adminHash')).toBe(adminHash);
    expect(getConfig('barHash')).toBe(barHash);
    // Keep legacy JSON present throughout the rest of the test suite.
  });
  it('erstellt Event, Teams und verhindert zwei aktive Events', async () => {
    let res = await request('/events', 'POST', { name: 'Testevent' }, 'admin');
    expect(res.status).toBe(201);
    eventId = res.body.id;
    expect((await request('/snapshot?eventId=' + eventId)).status).toBe(404);
    res = await request('/teams', 'POST', { eventId, name: 'Team A', color: '#ff4488' }, 'admin');
    expect(res.status).toBe(201);
    teamId = res.body.id;
    expect((await request('/events/' + eventId + '/start', 'POST', {}, 'admin')).status).toBe(200);
    const other = await request('/events', 'POST', { name: 'Anderes Event' }, 'admin');
    expect((await request('/events/' + other.body.id + '/start', 'POST', {}, 'admin')).status).toBe(409);
  });
  it('erlaubt Bar-Team-Anlage nur für das aktuelle Event und behandelt Wiederholungen idempotent', async () => {
    const input = {
      eventId,
      requestId: randomUUID(),
      name: 'Bar-Team',
      color: '#36cfff',
      emoji: '',
      shortName: 'BT',
    };
    expect((await request('/bar/teams', 'POST', input)).status).toBe(401);
    expect((await request('/bar/teams', 'POST', input, 'bar', false)).status).toBe(403);
    expect(
      (await request('/bar/teams', 'POST', { ...input, eventId: randomUUID() }, 'bar')).status,
    ).toBe(409);
    expect((await request('/bar/teams', 'POST', { ...input, logoId: randomUUID() }, 'bar')).status).toBe(
      400,
    );
    const first = await request('/bar/teams', 'POST', input, 'bar');
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      id: input.requestId,
      count: 0,
      active: true,
      logoId: null,
      name: 'Bar-Team',
    });
    const repeat = await request('/bar/teams', 'POST', input, 'bar');
    expect(repeat.status).toBe(200);
    expect(repeat.body.id).toBe(first.body.id);
    expect((await request('/bar/teams', 'POST', { ...input, name: 'Andere Daten' }, 'bar')).status).toBe(
      409,
    );
    expect(
      (
        await request(
          '/teams/' + first.body.id,
          'PATCH',
          { name: 'Bearbeitung', color: '#ffffff' },
          'bar',
        )
      ).status,
    ).toBe(403);
    expect((await request('/teams/' + first.body.id, 'DELETE', {}, 'bar')).status).toBe(403);
    const state = await request('/snapshot');
    expect(state.body.teams.filter((team: { name: string }) => team.name === 'Bar-Team')).toHaveLength(
      1,
    );
  });
  it('schreibt parallele Erfassungen atomar und wiederholte IDs nur einmal', async () => {
    const client = connectSocket(base, { transports: ['websocket'], reconnection: false });
    await new Promise<void>((res, rej) => {
      client.once('connect', res);
      client.once('connect_error', rej);
    });
    const invalidated = new Promise<{ type: string; revision: number }>((res) => {
      client.on('state:invalidated', (v) => {
        if (v.type === 'shots:updated') res(v);
      });
    });
    requestId = randomUUID();
    const results = await Promise.all([
      request('/teams/' + teamId + '/shots', 'POST', { requestId }, 'bar'),
      request('/teams/' + teamId + '/shots', 'POST', { requestId }, 'bar'),
      request('/teams/' + teamId + '/shots', 'POST', { requestId: randomUUID() }, 'bar'),
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([200, 201, 201]);
    expect((await invalidated).revision).toBeGreaterThan(0);
    client.close();
    shotId = results[0].body.id;
    const s = await request('/snapshot');
    expect(s.body.teams[0].count).toBe(2);
    expect(s.body.shots).toHaveLength(2);
    expect(s.body.shots[0].sessionId).toBeUndefined();
  });
  it('macht eine Erfassung genau einmal rückgängig', async () => {
    const undo = randomUUID();
    expect(
      (await request('/shots/' + shotId + '/reverse', 'POST', { requestId: undo }, 'bar')).status,
    ).toBe(200);
    expect(
      (await request('/shots/' + shotId + '/reverse', 'POST', { requestId: undo }, 'bar')).status,
    ).toBe(200);
    expect(
      (await request('/shots/' + shotId + '/reverse', 'POST', { requestId: randomUUID() }, 'bar'))
        .status,
    ).toBe(409);
    expect((await request('/snapshot')).body.teams[0].count).toBe(1);
    expect(
      (
        await request(
          '/teams/' + teamId + '/correction',
          'POST',
          { requestId: randomUUID(), delta: -5, note: 'Test' },
          'admin',
        )
      ).status,
    ).toBe(409);
  });
  it('validiert Origins und lädt sichere lokale Bilder hoch', async () => {
    const wrong = await fetch(base + '/api/v1/events', {
      method: 'POST',
      headers: {
        Cookie: adminCookie,
        'X-CSRF-Token': adminCsrf,
        'Content-Type': 'application/json',
        Origin: 'https://foreign.invalid',
      },
      body: JSON.stringify({ name: 'Fehlversuch' }),
    });
    expect(wrong.status).toBe(403);
    const sharp = (await import('sharp')).default;
    const pixels = Buffer.alloc(12 * 8 * 4);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 12; x++) {
        const i = (y * 12 + x) * 4;
        pixels[i] = 255;
        pixels[i + 1] = 68;
        pixels[i + 2] = 136;
        pixels[i + 3] = x === 0 || x === 11 || y === 0 || y === 7 ? 255 : 0;
      }
    const png = await sharp(pixels, { raw: { width: 12, height: 8, channels: 4 } })
      .png()
      .toBuffer();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'logo.png');
    const result = await fetch(base + '/api/v1/media', {
      method: 'POST',
      headers: { Cookie: adminCookie, 'X-CSRF-Token': adminCsrf, Origin: base },
      body: form,
    });
    expect(result.status).toBe(201);
    const { id } = await result.json();
    const media = await fetch(base + '/api/v1/media/' + id);
    expect(media.status).toBe(200);
    expect(media.headers.get('content-type')).toContain('image/webp');
    const alpha = await sharp(Buffer.from(await media.arrayBuffer())).stats();
    expect(alpha.channels[3]).toMatchObject({ min: 0, max: 255 });
    expect(
      (
        await request(
          '/teams/' + teamId,
          'PATCH',
          { name: 'Team A', color: '#ff4488', logoId: id },
          'admin',
        )
      ).status,
    ).toBe(200);
  });
  it('speichert Konfiguration, archiviert Teams, behält Historie', async () => {
    expect(
      (
        await request(
          '/settings?eventId=' + eventId,
          'PATCH',
          {
            ...defaultDashboard,
            teamLimit: 3,
            teamTitle: 'Übersicht neu',
            statisticsTitle: '',
            lineWidth: 7,
          },
          'admin',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          '/branding?eventId=' + eventId,
          'PATCH',
          {
            ...defaultBranding,
            name: 'Event-Marke',
            showName: false,
            backgroundTransparency: 25,
            backgroundLayer: 'frame',
            backgroundFit: 'fill',
            frameInset: 8,
          },
          'admin',
        )
      ).status,
    ).toBe(200);
    expect((await request('/teams/' + teamId + '?hard=true', 'DELETE', {}, 'admin')).status).toBe(409);
    expect((await request('/teams/' + teamId, 'DELETE', {}, 'admin')).status).toBe(200);
    const s = await request('/snapshot');
    expect(s.body.dashboard).toMatchObject({
      teamLimit: 3,
      teamTitle: 'Übersicht neu',
      statisticsTitle: '',
      lineWidth: 7,
    });
    expect(s.body.branding).toMatchObject({
      name: 'Event-Marke',
      showName: false,
      backgroundTransparency: 25,
      backgroundLayer: 'frame',
      backgroundFit: 'fill',
      frameInset: 8,
    });
    expect(s.body.teams[0].active).toBe(false);
    expect(s.body.shots).toHaveLength(3);
    expect(
      (await request('/teams/' + teamId + '/shots', 'POST', { requestId: randomUUID() }, 'bar')).status,
    ).toBe(409);
    expect((await request('/events/' + eventId + '/end', 'POST', {}, 'admin')).status).toBe(200);
    expect((await request('/snapshot')).body.event).toBeNull();
    expect(
      (
        await request(
          '/bar/teams',
          'POST',
          { eventId, requestId: randomUUID(), name: 'Kein Team', color: '#ffffff' },
          'bar',
        )
      ).status,
    ).toBe(409);
    expect((await request('/snapshot?eventId=' + eventId)).body.teams[0].count).toBe(1);
  });
  it('setzt Event-Overrides und globale Einstellungen getrennt zurück, ohne Daten oder Medien zu löschen', async () => {
    const { db, getConfig } = await import('../apps/backend/src/database/db.ts');
    const historic = (await request('/snapshot?eventId=' + eventId)).body;
    const logoId = historic.teams[0].logoId;
    expect(logoId).toBeTruthy();
    const adminHash = getConfig('adminHash'),
      barHash = getConfig('barHash');
    const globalBrand = { ...defaultBranding, name: 'Globaler Test', logoId };
    const globalDash = { ...defaultDashboard, teamTitle: 'Globaler Titel', teamLimit: 9 };
    expect((await request('/branding', 'PATCH', globalBrand, 'admin')).status).toBe(200);
    expect((await request('/settings', 'PATCH', globalDash, 'admin')).status).toBe(200);
    const created = await request('/events', 'POST', { name: 'Reset-Testevent' }, 'admin');
    const eid = created.body.id;
    const customBrand = { ...defaultBranding, name: 'Eigenes Event' };
    const customDash = { ...defaultDashboard, teamTitle: 'Eigener Titel' };
    expect((await request('/branding?eventId=' + eid, 'PATCH', customBrand, 'admin')).status).toBe(200);
    expect((await request('/settings?eventId=' + eid, 'PATCH', customDash, 'admin')).status).toBe(200);
    const t = await request(
      '/teams',
      'POST',
      { eventId: eid, name: 'Reset-Team', color: '#ffffff', logoId },
      'admin',
    );
    expect(t.status).toBe(201);
    expect((await request('/events/' + eid + '/start', 'POST', {}, 'admin')).status).toBe(200);
    expect(
      (await request('/teams/' + t.body.id + '/shots', 'POST', { requestId: randomUUID() }, 'bar'))
        .status,
    ).toBe(201);
    // Global factory reset must not alter an overridden active or archived event.
    expect((await request('/branding', 'PATCH', defaultBranding, 'admin')).status).toBe(200);
    expect((await request('/settings', 'PATCH', defaultDashboard, 'admin')).status).toBe(200);
    let active = (await request('/snapshot')).body;
    expect(active.branding).toEqual(customBrand);
    expect(active.dashboard).toEqual(customDash);
    const resetBrand = '/branding/override?eventId=' + eid;
    const resetDash = '/settings/override?eventId=' + eid;
    expect((await request(resetBrand, 'DELETE', {}, 'bar')).status).toBe(403);
    expect((await request('/branding/override?eventId=' + eventId, 'DELETE', {}, 'admin')).status).toBe(
      409,
    );
    expect((await request(resetBrand, 'DELETE', {}, 'admin')).body).toEqual({
      ok: true,
      value: defaultBranding,
    });
    expect((await request(resetDash, 'DELETE', {}, 'admin')).body).toEqual({
      ok: true,
      value: defaultDashboard,
    });
    expect(db.prepare('SELECT branding,dashboard FROM events WHERE id=?').get(eid)).toEqual({
      branding: null,
      dashboard: null,
    });
    expect((await request('/branding', 'PATCH', globalBrand, 'admin')).status).toBe(200);
    expect((await request('/settings', 'PATCH', globalDash, 'admin')).status).toBe(200);
    active = (await request('/snapshot')).body;
    expect(active.branding).toEqual(globalBrand);
    expect(active.dashboard).toEqual(globalDash);
    expect(active.teams[0]).toMatchObject({ count: 1, logoId });
    expect(active.shots).toHaveLength(1);
    expect((await request('/snapshot?eventId=' + eventId)).body.branding).toEqual(historic.branding);
    expect((await request('/snapshot?eventId=' + eventId)).body.dashboard).toEqual(historic.dashboard);
    expect((await fetch(base + '/api/v1/media/' + logoId)).status).toBe(200);
    expect(getConfig('adminHash')).toBe(adminHash);
    expect(getConfig('barHash')).toBe(barHash);
  });
  it('erstellt konsistentes ZIP und stellt es wieder her', async () => {
    const resp = await fetch(base + '/api/v1/backup/download', {
      method: 'POST',
      headers: { Cookie: adminCookie, 'X-CSRF-Token': adminCsrf, 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(resp.status).toBe(200);
    const blob = await resp.blob();
    expect(blob.size).toBeGreaterThan(100);
    const form = new FormData();
    form.append('file', blob, 'test.zip');
    form.append('confirm', 'RESTORE');
    const restore = await fetch(base + '/api/v1/backup/restore', {
      method: 'POST',
      headers: { Cookie: adminCookie, 'X-CSRF-Token': adminCsrf },
      body: form,
    });
    expect(restore.status).toBe(200);
    expect((await request('/auth', 'GET', undefined, 'admin')).body.role).toBeNull();
    expect((await request('/snapshot?eventId=' + eventId)).body.teams[0].count).toBe(1);
  });
});
