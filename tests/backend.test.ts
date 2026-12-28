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
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#ff4488' } })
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
          { ...defaultDashboard, teamLimit: 3 },
          'admin',
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          '/branding?eventId=' + eventId,
          'PATCH',
          { ...defaultBranding, name: 'Event-Marke' },
          'admin',
        )
      ).status,
    ).toBe(200);
    expect((await request('/teams/' + teamId + '?hard=true', 'DELETE', {}, 'admin')).status).toBe(409);
    expect((await request('/teams/' + teamId, 'DELETE', {}, 'admin')).status).toBe(200);
    const s = await request('/snapshot');
    expect(s.body.dashboard.teamLimit).toBe(3);
    expect(s.body.branding.name).toBe('Event-Marke');
    expect(s.body.teams[0].active).toBe(false);
    expect(s.body.shots).toHaveLength(3);
    expect(
      (await request('/teams/' + teamId + '/shots', 'POST', { requestId: randomUUID() }, 'bar')).status,
    ).toBe(409);
    expect((await request('/events/' + eventId + '/end', 'POST', {}, 'admin')).status).toBe(200);
    expect((await request('/snapshot')).body.event).toBeNull();
    expect((await request('/snapshot?eventId=' + eventId)).body.teams[0].count).toBe(1);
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
