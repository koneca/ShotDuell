import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import { z, ZodError } from 'zod';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync, rmSync, existsSync } from 'node:fs';
import { db, getConfig, setConfig, uploads } from './database/db.ts';
import {
  requireRole,
  readSession,
  sameOrigin,
  authInfo,
  login,
  logout,
  hashSecret,
  verifySecret,
  distinctCredentials,
  equal,
} from './middleware/auth.ts';
import {
  assert,
  HttpError,
  listEvents,
  getEvent,
  activeEvent,
  snapshot,
  createEvent,
  eventAction,
  insertTeam,
  insertBarTeam,
  updateTeam,
  archiveTeam,
  reactivate,
  findTeam,
  recordShot,
  reverseShot,
  audit,
  saveSettings,
  resetSettings,
} from './services/store.ts';
import { backupList, backupPath, createBackup, restoreBackup, maintenance } from './services/backup.ts';
import {
  brandingSchema,
  dashboardSchema,
  teamSchema,
  defaultBranding,
  defaultDashboard,
} from '@shotduell/shared';
import type { Request, Response, NextFunction } from 'express';
const id = z.string().uuid();
const eventQuery = z.string().uuid().optional();
const endpointId = (req: Request) => id.parse(req.params.id);
const str = z.string().min(1).max(128);
const visibleSnapshot = (req: Request) => {
  const s = snapshot(eventQuery.parse(req.query.eventId));
  assert(s.event?.status !== 'draft' || req.session?.role === 'admin', 'Event nicht gefunden', 404);
  return s;
};
const admin = requireRole('admin'),
  bar = requireRole('admin', 'bar');
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 },
});
const backupUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024, files: 1, fields: 1 },
});
export function makeApp(notify: (type: string, revision: number) => void = () => {}) {
  const app = express();
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginOpenerPolicy: false,
      strictTransportSecurity: process.env.COOKIE_SECURE === 'true' ? undefined : false,
    }),
  );
  app.use(cookieParser());
  app.use(
    '/api/v1',
    express.json({ limit: '256kb' }),
    sameOrigin,
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      if (maintenance() && req.path !== '/health')
        return res.status(503).json({ error: 'Wartung läuft' });
      next();
    },
    readSession,
  );
  const api = express.Router();
  app.use('/api/v1', api);
  const signal = (req: Request, type: string, target: string) =>
    notify(type, audit(req.session?.role ?? 'system', type, target));
  const loginLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 12,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Zu viele Anmeldeversuche. Bitte später erneut versuchen.' },
  });
  api.get('/health', (_req, res) => res.json({ ok: true, maintenance: maintenance() }));
  api.get('/auth', (req, res) => res.json(authInfo(req)));
  api.post('/auth/setup', loginLimiter, async (req, res) => {
    const { token, password, pin } = z.object({ token: str, password: str, pin: str }).parse(req.body);
    assert(!getConfig('adminHash'), 'Bereits eingerichtet', 409);
    assert(equal(token, getConfig<string>('setupToken') ?? ''), 'Falscher Setup-Code', 403);
    distinctCredentials(password, pin);
    const [ah, bh] = await Promise.all([hashSecret(password), hashSecret(pin)]);
    db.transaction(() => {
      assert(!getConfig('adminHash'), 'Bereits eingerichtet', 409);
      setConfig('adminHash', ah);
      setConfig('barHash', bh);
      setConfig('setupToken', null);
    })();
    res.json(login(req, res, 'admin'));
  });
  for (const role of ['admin', 'bar'] as const)
    api.post('/auth/' + role, loginLimiter, async (req, res) => {
      const { secret } = z.object({ secret: str }).parse(req.body);
      const hash = getConfig<string>(role === 'admin' ? 'adminHash' : 'barHash');
      assert(hash && (await verifySecret(hash, secret)), 'Anmeldung fehlgeschlagen', 401);
      res.json(login(req, res, role));
    });
  api.post('/auth/logout', bar, (req, res) => {
    logout(req, res);
    res.json({ ok: true });
  });
  api.patch('/auth/security', admin, loginLimiter, async (req, res) => {
    const { current, password, pin } = z
      .object({ current: str, password: str.optional(), pin: str.optional() })
      .refine((v) => v.password || v.pin, 'Keine Änderung')
      .parse(req.body);
    assert(
      await verifySecret(getConfig<string>('adminHash')!, current),
      'Aktuelles Passwort falsch',
      403,
    );
    if (password) assert(password.length >= 12, 'Passwort mindestens 12 Zeichen');
    if (pin) assert(/^\d{6,12}$/.test(pin), 'PIN: 6–12 Ziffern');
    if (password && pin) distinctCredentials(password, pin);
    if (password && !pin)
      assert(
        !(await verifySecret(getConfig<string>('barHash')!, password)),
        'PIN und Passwort müssen unterschiedlich sein',
      );
    if (pin && !password)
      assert(
        !(await verifySecret(getConfig<string>('adminHash')!, pin)),
        'PIN und Passwort müssen unterschiedlich sein',
      );
    const ah = password ? await hashSecret(password) : undefined,
      bh = pin ? await hashSecret(pin) : undefined;
    db.transaction(() => {
      if (ah) setConfig('adminHash', ah);
      if (bh) setConfig('barHash', bh);
      db.prepare('DELETE FROM sessions WHERE id<>?').run(req.session!.id);
    })();
    signal(req, 'security:updated', 'credentials');
    res.json({ ok: true });
  });
  api.get('/snapshot', (req, res) => res.json(visibleSnapshot(req)));
  api.get('/events/active', (_req, res) => res.json(activeEvent() ?? null));
  api.get('/events', (req, res) =>
    res.json(
      req.session?.role === 'admin' ? listEvents() : listEvents().filter((e) => e.status !== 'draft'),
    ),
  );
  api.get('/teams', (req, res) => res.json(visibleSnapshot(req).teams));
  api.get('/statistics', (req, res) => res.json(visibleSnapshot(req)));
  api.get('/settings/public', (req, res) => {
    const s = visibleSnapshot(req);
    res.json({ branding: s.branding, dashboard: s.dashboard });
  });
  api.get('/settings/global', admin, (_req, res) =>
    res.json({
      branding: brandingSchema.parse(getConfig('branding') ?? defaultBranding),
      dashboard: dashboardSchema.parse(getConfig('dashboard') ?? defaultDashboard),
      autoBackup: !!getConfig('autoBackup'),
    }),
  );
  api.post('/events', admin, (req, res) => {
    const x = z
      .object({ name: z.string().trim().min(1).max(100), cloneId: id.optional() })
      .parse(req.body);
    const e = createEvent(x.name, x.cloneId);
    signal(req, 'event:created', e.id);
    res.status(201).json(e);
  });
  api.patch('/events/:id', admin, (req, res) => {
    const eventId = endpointId(req),
      e = getEvent(eventId);
    assert(e && ['draft', 'active'].includes(e.status), 'Event nicht bearbeitbar', 409);
    const { name } = z.object({ name: z.string().trim().min(1).max(100) }).parse(req.body);
    db.prepare('UPDATE events SET name=? WHERE id=?').run(name, eventId);
    signal(req, 'event:updated', eventId);
    res.json(getEvent(eventId));
  });
  for (const action of ['start', 'end', 'archive'])
    api.post('/events/:id/' + action, admin, (req, res) => {
      const e = eventAction(endpointId(req), action);
      signal(req, 'event:' + action, e.id);
      res.json(e);
    });
  api.post('/teams', admin, (req, res) => {
    const x = teamSchema.extend({ eventId: id }).parse(req.body);
    const t = insertTeam(x.eventId, x);
    signal(req, 'teams:created', t.id);
    res.status(201).json(t);
  });
  api.post('/bar/teams', bar, (req, res) => {
    const { eventId, requestId, ...input } = teamSchema
      .pick({ name: true, shortName: true, color: true, emoji: true })
      .extend({ eventId: id, requestId: id })
      .strict()
      .parse(req.body);
    const result = insertBarTeam(eventId, input, requestId);
    if (!result.duplicate) signal(req, 'teams:created', result.team.id);
    res.status(result.duplicate ? 200 : 201).json(result.team);
  });
  api.patch('/teams/:id', admin, (req, res) => {
    const t = updateTeam(endpointId(req), teamSchema.parse(req.body));
    signal(req, 'teams:updated', t.id);
    res.json(t);
  });
  api.delete('/teams/:id', admin, (req, res) => {
    const teamId = endpointId(req);
    archiveTeam(teamId, req.query.hard === 'true');
    signal(req, 'teams:archived', teamId);
    res.json({ ok: true });
  });
  api.post('/teams/:id/reactivate', admin, (req, res) => {
    const teamId = endpointId(req);
    reactivate(teamId);
    signal(req, 'teams:updated', teamId);
    res.json({ ok: true });
  });
  api.post('/teams/:id/shots', bar, (req, res) => {
    const t = endpointId(req),
      x = z.object({ requestId: id }).parse(req.body);
    const r = recordShot({
      teamId: t,
      delta: 1,
      requestId: x.requestId,
      sessionId: req.session!.id,
      admin: false,
    });
    if (!r.duplicate) signal(req, 'shots:updated', t);
    res.status(r.duplicate ? 200 : 201).json(r);
  });
  api.post('/teams/:id/correction', admin, (req, res) => {
    const t = endpointId(req),
      x = z
        .object({
          requestId: id,
          delta: z
            .number()
            .int()
            .min(-100000)
            .max(100000)
            .refine((n) => n !== 0),
          note: z.string().trim().min(1).max(200),
        })
        .parse(req.body);
    const r = recordShot({ teamId: t, ...x, sessionId: req.session!.id, admin: true });
    if (!r.duplicate) signal(req, 'shots:updated', t);
    res.json(r);
  });
  api.post('/shots/:id/reverse', bar, (req, res) => {
    const shotId = endpointId(req),
      x = z.object({ requestId: id }).parse(req.body);
    const r = reverseShot(shotId, x.requestId, req.session!.id, req.session!.role === 'admin');
    if (!r.duplicate) signal(req, 'shots:updated', shotId);
    res.json(r);
  });
  api.get('/history', admin, (req, res) =>
    res.json(snapshot(eventQuery.parse(req.query.eventId), true).shots.map(({ sessionId, ...x }) => x)),
  );
  for (const kind of ['branding', 'dashboard'] as const) {
    api.patch('/' + (kind === 'dashboard' ? 'settings' : kind), admin, (req, res) => {
      const eventId = eventQuery.parse(req.query.eventId),
        value = (kind === 'branding' ? brandingSchema : dashboardSchema).parse(req.body);
      saveSettings(kind, value, eventId);
      signal(req, kind + ':updated', eventId ?? 'global');
      res.json(value);
    });
    api.delete('/' + (kind === 'dashboard' ? 'settings' : kind) + '/override', admin, (req, res) => {
      const eventId = id.parse(req.query.eventId);
      const value = resetSettings(kind, eventId);
      signal(req, kind + ':updated', eventId);
      res.json({ ok: true, value });
    });
  }
  api.post('/media', admin, imageUpload.single('file'), async (req, res) => {
    assert(req.file, 'Datei fehlt');
    const image = sharp(req.file.buffer, { limitInputPixels: 20_000_000, failOn: 'error' });
    const meta = await image.metadata();
    assert(
      ['png', 'jpeg', 'webp', 'gif', 'avif'].includes(meta.format ?? ''),
      'Nur PNG/JPEG/WebP/GIF/AVIF erlaubt',
      415,
    );
    const data = await image
      .rotate()
      .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const mediaId = randomUUID(),
      filename = mediaId + '.webp',
      path = resolve(uploads, filename);
    writeFileSync(path, data, { flag: 'wx' });
    try {
      db.prepare('INSERT INTO media VALUES(?,?,?)').run(mediaId, filename, Date.now());
    } catch (e) {
      rmSync(path, { force: true });
      throw e;
    }
    signal(req, 'media:created', mediaId);
    res.status(201).json({ id: mediaId });
  });
  api.get('/media/:id', (req, res) => {
    const mediaId = endpointId(req);
    const row = db.prepare('SELECT filename FROM media WHERE id=?').get(mediaId) as
      { filename: string } | undefined;
    assert(row && /^[a-f0-9-]{36}\.webp$/.test(row.filename), 'Bild nicht gefunden', 404);
    res.set('Cache-Control', 'public, max-age=86400');
    res.type('image/webp').sendFile(resolve(uploads, row.filename));
  });
  api.get('/export', admin, (req, res) => {
    const s = snapshot(eventQuery.parse(req.query.eventId), true);
    assert(s.event, 'Kein Event', 404);
    const format = z.enum(['csv', 'json']).default('csv').parse(req.query.format);
    res.attachment('shotduell-' + s.event.id + '.' + format);
    if (format === 'json') return res.json({ ...s, shots: s.shots.map(({ sessionId, ...x }) => x) });
    // Escape formula-like cells (CSV opened in spreadsheet software).
    const csv = (v: unknown) => {
      let x = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(x)) x = "'" + x;
      return '"' + x.replaceAll('"', '""') + '"';
    };
    res
      .type('text/csv')
      .send(
        '\uFEFF' +
          [
            ['Zeitpunkt (UTC)', 'Team', 'Änderung', 'Notiz'],
            ...s.shots.map((x) => [new Date(x.timestamp).toISOString(), x.teamName, x.delta, x.note]),
          ]
            .map((row) => row.map((v, i) => (i === 2 && typeof v === 'number' ? v : csv(v))).join(';'))
            .join('\r\n'),
      );
  });
  api.get('/backup', admin, (_req, res) =>
    res.json({ autoBackup: !!getConfig('autoBackup'), files: backupList() }),
  );
  api.patch('/backup', admin, (req, res) => {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    setConfig('autoBackup', enabled);
    res.json({ ok: true });
  });
  api.post('/backup/download', admin, async (_req, res) => {
    const data = await createBackup();
    res.attachment('shotduell-backup-' + new Date().toISOString().slice(0, 10) + '.zip').send(data);
  });
  api.get('/backup/files/:name', admin, (req, res) => res.download(backupPath(String(req.params.name))));
  api.post('/backup/restore', admin, backupUpload.single('file'), async (req, res) => {
    assert(req.file && req.body.confirm === 'RESTORE', 'Wiederherstellung bestätigen');
    await restoreBackup(req.file.buffer);
    logout(req, res);
    notify('state:invalidated', Number(getConfig('revision') ?? 0));
    res.json({ ok: true });
  });
  api.get('/audit', admin, (_req, res) =>
    res.json(db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 200').all()),
  );
  api.use((_req, res) => res.status(404).json({ error: 'API-Endpunkt nicht gefunden' }));
  const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
  if (existsSync(resolve(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false }));
    app.get(/.*/, (_req, res) => res.sendFile(resolve(dist, 'index.html')));
  } else
    app.get('/', (_req, res) => res.send('Frontend noch nicht gebaut. npm run dev oder npm run build.'));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError)
      return res
        .status(400)
        .json({ error: err.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; ') });
    if (err instanceof multer.MulterError)
      return res.status(400).json({ error: 'Upload fehlgeschlagen: ' + err.code });
    if (err instanceof SyntaxError)
      return res.status(400).json({ error: 'Ungültige Anfrage oder Datei' });
    console.error(err);
    res.status(500).json({ error: 'Interner Serverfehler' });
  });
  return app;
}
