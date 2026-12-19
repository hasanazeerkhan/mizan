// Pure backup logic: one JSON file holds every app's data.
import { APP_KEYS } from './store.js';
import { normalizeReflect } from '../apps/reflect/logic.js';

export const BACKUP_FORMAT = 'assist-backup';
export const BACKUP_VERSION = 1;
export const AUTO_BACKUP_EVERY_DAYS = 7;
export const KEEP_AUTO_BACKUPS = 4;

export function buildBackup(getData, now = new Date()) {
  const apps = {};
  for (const key of APP_KEYS) apps[key] = getData(key);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    apps,
  };
}

// Returns { ok: true, apps } or { ok: false, error }.
export function parseBackup(text) {
  let data;
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  // A Second Look (or old Fieldnotes) backup only fills Reflect.
  if (data && data.format !== BACKUP_FORMAT) {
    const reflect = normalizeReflect(data);
    if (reflect) return { ok: true, apps: { reflect }, source: 'second-look', partial: true };
  }
  if (!data || data.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'This is not an Assist or Second Look backup file.' };
  }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of Assist.' };
  }
  if (!data.apps || typeof data.apps !== 'object') {
    return { ok: false, error: 'The backup has no app data.' };
  }
  const apps = {};
  for (const key of APP_KEYS) {
    const value = data.apps[key];
    if (value !== undefined && (typeof value !== 'object' || value === null || Array.isArray(value))) {
      return { ok: false, error: `The ${key} data in this backup is damaged.` };
    }
    if (value !== undefined) apps[key] = value;
  }
  if (apps.reflect) apps.reflect = normalizeReflect(apps.reflect) || apps.reflect;
  return { ok: true, apps, exportedAt: data.exportedAt, source: 'assist', partial: false };
}

export function isAutoBackupDue(lastIso, now = new Date()) {
  if (!lastIso) return true;
  const last = Date.parse(lastIso);
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last >= AUTO_BACKUP_EVERY_DAYS * 86400000;
}

export function backupFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `assist-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// Given a list of auto-backup file names, returns the ones to delete.
export function backupsToPrune(names, keep = KEEP_AUTO_BACKUPS) {
  return names
    .filter((n) => /^assist-backup-\d{4}-\d{2}-\d{2}\.json$/.test(n))
    .sort()
    .reverse()
    .slice(keep);
}
