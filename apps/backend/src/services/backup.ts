import AdmZip from 'adm-zip';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  rmSync,
  existsSync,
  statSync,
} from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { db, dbPath, uploads, backups, openDB, getConfig } from '../database/db.ts';
import { assert } from './store.ts';
let busy = false;
export const maintenance = () => busy;
const maxBackup = 150 * 1024 * 1024;
export async function createBackup() {
  assert(!busy, 'Wartung läuft', 503);
  busy = true;
  const temp = resolve(backups, '.' + randomUUID() + '.db');
  try {
    await db.backup(temp);
    const zip = new AdmZip();
    zip.addFile(
      'manifest.json',
      Buffer.from(
        JSON.stringify({ format: 'shotduell-backup', version: 1, createdAt: new Date().toISOString() }),
      ),
    );
    zip.addLocalFile(temp, '', 'database.db');
    for (const name of readdirSync(uploads)) {
      if (/^[a-f0-9-]{36}\.webp$/.test(name)) zip.addLocalFile(resolve(uploads, name), 'uploads');
    }
    const result = zip.toBuffer();
    assert(result.length <= maxBackup, 'Backup zu groß', 413);
    return result;
  } finally {
    rmSync(temp, { force: true });
    busy = false;
  }
}
export async function restoreBackup(buffer: Buffer) {
  assert(!busy, 'Wartung läuft', 503);
  busy = true;
  const stage = resolve(backups, '.restore-' + randomUUID()),
    stageDB = resolve(stage, 'database.db'),
    stageUploads = resolve(stage, 'uploads');
  const rollbackDB = resolve(dirname(dbPath), '.rollback-' + randomUUID() + '.db'),
    rollbackUploads = resolve(dirname(uploads), '.rollback-' + randomUUID());
  let disconnected = false,
    swappedDB = false,
    swappedUploads = false,
    oldUploadMoved = false,
    oldDbMoved = false,
    completed = false;
  try {
    mkdirSync(stageUploads, { recursive: true });
    const zip = new AdmZip(buffer),
      entries = zip.getEntries();
    let size = 0;
    const names = new Set<string>();
    for (const entry of entries) {
      if (entry.isDirectory) {
        assert(entry.entryName === 'uploads/', 'Ungültiger Backup-Pfad');
        continue;
      }
      const name = entry.entryName;
      assert(
        name === 'manifest.json' ||
          name === 'database.db' ||
          /^uploads\/[a-f0-9-]{36}\.webp$/.test(name),
        'Ungültiger Backup-Pfad',
      );
      assert(!names.has(name), 'Doppelter Backup-Eintrag');
      names.add(name);
      size += entry.header.size;
      assert(size <= maxBackup, 'Backup entpackt zu groß', 413);
      const data = entry.getData();
      assert(data.length === entry.header.size, 'Ungültige Dateigröße');
      writeFileSync(resolve(stage, name), data);
    }
    assert(names.has('manifest.json') && names.has('database.db'), 'Backup unvollständig');
    const manifest = JSON.parse(readFileSync(resolve(stage, 'manifest.json'), 'utf8'));
    assert(
      manifest.format === 'shotduell-backup' && manifest.version === 1,
      'Unbekanntes Backup-Format',
    );
    const check = new Database(stageDB, { readonly: true, fileMustExist: true });
    try {
      assert(
        check.pragma('user_version', { simple: true }) === 1 &&
          check.pragma('integrity_check', { simple: true }) === 'ok',
        'Beschädigte oder inkompatible Datenbank',
      );
      assert(
        check
          .prepare(
            "SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name IN ('config','events','teams','shots','sessions','media','audit')",
          )
          .get() &&
          (
            check
              .prepare(
                "SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name IN ('config','events','teams','shots','sessions','media','audit')",
              )
              .get() as { n: number }
          ).n === 7,
        'Backup-Schema ungültig',
      );
      assert(
        check.prepare("SELECT value FROM config WHERE key='adminHash'").get(),
        'Backup enthält keine Admin-Anmeldung',
      );
      assert(
        (check.pragma('foreign_key_check') as unknown[]).length === 0,
        'Backup enthält ungültige Verknüpfungen',
      );
      for (const row of check.prepare('SELECT filename FROM media').all() as { filename: string }[])
        assert(
          /^[a-f0-9-]{36}\.webp$/.test(row.filename) && existsSync(resolve(stageUploads, row.filename)),
          'Backup ohne erforderliche Bilder',
        );
    } finally {
      check.close();
    }
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
    disconnected = true;
    rmSync(dbPath + '-wal', { force: true });
    rmSync(dbPath + '-shm', { force: true });
    renameSync(dbPath, rollbackDB);
    oldDbMoved = true;
    renameSync(stageDB, dbPath);
    swappedDB = true;
    renameSync(uploads, rollbackUploads);
    oldUploadMoved = true;
    renameSync(stageUploads, uploads);
    swappedUploads = true;
    openDB();
    disconnected = false;
    db.prepare('DELETE FROM sessions').run();
    completed = true;
  } catch (error) {
    if (oldDbMoved || oldUploadMoved) {
      if (!disconnected) {
        db.close();
        disconnected = true;
      }
      if (swappedDB) {
        rmSync(dbPath, { force: true });
        rmSync(dbPath + '-wal', { force: true });
        rmSync(dbPath + '-shm', { force: true });
      }
      if (oldDbMoved) renameSync(rollbackDB, dbPath);
      if (swappedUploads) rmSync(uploads, { recursive: true, force: true });
      if (oldUploadMoved) renameSync(rollbackUploads, uploads);
    }
    if (disconnected) openDB();
    throw error;
  } finally {
    rmSync(stage, { recursive: true, force: true });
    if (completed) {
      rmSync(rollbackDB, { force: true });
      rmSync(rollbackUploads, { recursive: true, force: true });
    }
    busy = false;
  }
}
export async function automaticBackup() {
  if (!getConfig<boolean>('autoBackup') || busy || !getConfig('adminHash')) return;
  const date = new Date().toISOString().slice(0, 10),
    filename = 'auto-' + date + '.zip';
  const path = resolve(backups, filename);
  if (existsSync(path)) return;
  try {
    const buffer = await createBackup();
    writeFileSync(path + '.tmp', buffer);
    renameSync(path + '.tmp', path);
    const files = readdirSync(backups)
      .filter((n) => /^auto-\d{4}-\d{2}-\d{2}\.zip$/.test(n))
      .sort()
      .reverse();
    for (const name of files.slice(7)) rmSync(resolve(backups, name));
  } catch (error) {
    console.error('Automatisches Backup fehlgeschlagen', error);
  }
}
export function backupList() {
  return readdirSync(backups)
    .filter((n) => /^auto-\d{4}-\d{2}-\d{2}\.zip$/.test(n))
    .sort()
    .reverse()
    .map((name) => ({ name, size: statSync(resolve(backups, name)).size }));
}
export function backupPath(name: string) {
  assert(basename(name) === name && /^auto-\d{4}-\d{2}-\d{2}\.zip$/.test(name), 'Ungültiger Backupname');
  const path = resolve(backups, name);
  assert(existsSync(path), 'Backup nicht gefunden', 404);
  return path;
}
