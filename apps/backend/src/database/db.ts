import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { config } from './schema.ts';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { defaultBranding, defaultDashboard } from '@shotduell/shared';
export const dataDir = resolve(process.env.DATA_DIR ?? '../../data');
export const dbPath = resolve(process.env.DATABASE_PATH ?? resolve(dataDir, 'database', 'shotduell.db'));
export const uploads = resolve(dataDir, 'uploads');
export const backups = resolve(dataDir, 'backups');
for (const p of [dirname(dbPath), uploads, backups]) mkdirSync(p, { recursive: true });
export let db: Database.Database;
let orm: ReturnType<typeof drizzle>;
export function openDB() {
  db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version === 0) {
    db.transaction(() => {
      db.exec(
        readFileSync(fileURLToPath(new URL('./migrations/001_initial.sql', import.meta.url)), 'utf8'),
      );
      db.pragma('user_version = 1');
    })();
  } else if (version !== 1) throw new Error('Datenbankversion nicht unterstützt');
  orm = drizzle(db);
  if (!getConfig('branding')) setConfig('branding', defaultBranding);
  if (!getConfig('dashboard')) setConfig('dashboard', defaultDashboard);
  if (getConfig('revision') === undefined) setConfig('revision', 0);
  if (!getConfig('adminHash') && !getConfig('setupToken'))
    setConfig('setupToken', randomBytes(24).toString('hex'));
}
export function getConfig<T = unknown>(key: string): T | undefined {
  const item = orm.select().from(config).where(eq(config.key, key)).get();
  return item ? (JSON.parse(item.value) as T) : undefined;
}
export function setConfig(key: string, value: unknown) {
  orm
    .insert(config)
    .values({ key, value: JSON.stringify(value) })
    .onConflictDoUpdate({ target: config.key, set: { value: JSON.stringify(value) } })
    .run();
}
export function changed() {
  const rev = (getConfig<number>('revision') ?? 0) + 1;
  setConfig('revision', rev);
  return rev;
}
openDB();
