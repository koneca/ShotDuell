import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import argon2 from 'argon2';
import { db, getConfig, setConfig } from '../database/db.ts';
import { assert } from '../services/store.ts';
import type { Role, Auth } from '@shotduell/shared';
export type Session = { id: string; role: Role; csrf: string; expires: number };
declare module 'express-serve-static-core' {
  interface Request {
    session?: Session;
  }
}
const COOKIE = 'shotduell_session';
export const hashSecret = (secret: string) => argon2.hash(secret, { type: argon2.argon2id });
export const verifySecret = (hash: string, secret: string) =>
  argon2.verify(hash, secret).catch(() => false);
const sha = (v: string) => createHash('sha256').update(v).digest('hex');
export function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function readSession(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies[COOKIE];
  if (typeof token === 'string' && token.length === 64) {
    const row = db
      .prepare('SELECT * FROM sessions WHERE id=? AND expires>?')
      .get(sha(token), Date.now()) as Session | undefined;
    req.session = row;
  }
  next();
}
const cookieBase = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
};
export function login(req: Request, res: Response, role: Role): Auth {
  if (req.session) db.prepare('DELETE FROM sessions WHERE id=?').run(req.session.id);
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  const token = randomBytes(32).toString('hex'),
    csrf = randomBytes(32).toString('hex'),
    maxAge = role === 'admin' ? 12 * 3600000 : 24 * 3600000;
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(sha(token), role, csrf, Date.now() + maxAge);
  res.cookie(COOKIE, token, { ...cookieBase, maxAge });
  return { role, csrf, setupRequired: false };
}
export function logout(req: Request, res: Response) {
  if (req.session) db.prepare('DELETE FROM sessions WHERE id=?').run(req.session.id);
  res.clearCookie(COOKIE, cookieBase);
}
export function authInfo(req: Request): Auth {
  return {
    role: req.session?.role ?? null,
    csrf: req.session?.csrf ?? null,
    setupRequired: !getConfig('adminHash'),
  };
}
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    assert(req.session, 'Anmeldung erforderlich', 401);
    assert(roles.includes(req.session.role), 'Kein Zugriff', 403);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
      assert(equal(req.get('x-csrf-token') ?? '', req.session.csrf), 'Ungültiger CSRF-Token', 403);
    next();
  };
}
export function sameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    if (origin) {
      const expected = process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get('host')}`;
      assert(origin === expected, 'Fremder Ursprung nicht erlaubt', 403);
    }
    assert(req.get('sec-fetch-site') !== 'cross-site', 'Fremder Ursprung nicht erlaubt', 403);
    assert(
      req.is('application/json') || req.is('multipart/form-data'),
      'Content-Type nicht erlaubt',
      415,
    );
  }
  next();
}
export async function initializeCredentials() {
  if (!getConfig('adminHash') && process.env.ADMIN_INITIAL_PASSWORD && process.env.BAR_INITIAL_PIN) {
    const p = process.env.ADMIN_INITIAL_PASSWORD,
      pin = process.env.BAR_INITIAL_PIN;
    distinctCredentials(p, pin);
    const [ah, bh] = await Promise.all([hashSecret(p), hashSecret(pin)]);
    db.transaction(() => {
      setConfig('adminHash', ah);
      setConfig('barHash', bh);
      setConfig('setupToken', null);
    })();
  }
  if (!getConfig('adminHash'))
    console.log('Ersteinrichtung: Setup-Code (nur Serverkonsole): ' + getConfig('setupToken'));
}
export function distinctCredentials(password: string, pin: string) {
  assert(password.length >= 12 && password.length <= 128, 'Passwort: 12–128 Zeichen');
  assert(/^\d{6,12}$/.test(pin), 'PIN: 6–12 Ziffern');
  assert(password !== pin, 'PIN und Passwort müssen unterschiedlich sein');
}
