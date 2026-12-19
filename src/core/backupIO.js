// Backup file input/output: weekly automatic backups to the phone's
// Documents/Assist folder, manual export via the share sheet, and restore.
import { isNative } from './platform.js';
import { getData, setData, DEFAULTS, APP_KEYS } from './store.js';
import {
  buildBackup,
  parseBackup,
  isAutoBackupDue,
  backupFileName,
  backupsToPrune,
} from './backup.js';

const FOLDER = 'Mizan';

async function fs() {
  return import('@capacitor/filesystem');
}

async function writeToBestDirectory(path, data) {
  const { Filesystem, Directory, Encoding } = await fs();
  // Documents survives an app reinstall; Data is the safe fallback if the
  // phone refuses access to shared Documents.
  for (const directory of [Directory.Documents, Directory.Data]) {
    try {
      await Filesystem.writeFile({ path, data, directory, encoding: Encoding.UTF8, recursive: true });
      return directory;
    } catch (err) {
      console.warn(`Backup write to ${directory} failed`, err);
    }
  }
  throw new Error('Could not write the backup file.');
}

async function pruneOld(directory) {
  const { Filesystem } = await fs();
  try {
    const { files } = await Filesystem.readdir({ path: FOLDER, directory });
    const names = files.map((f) => (typeof f === 'string' ? f : f.name));
    for (const name of backupsToPrune(names)) {
      await Filesystem.deleteFile({ path: `${FOLDER}/${name}`, directory });
    }
  } catch (err) {
    console.warn('Could not prune old backups', err);
  }
}

export async function runAutoBackupIfDue(now = new Date(), force = false) {
  const meta = getData('meta');
  if (!isNative() || (!force && !isAutoBackupDue(meta.lastAutoBackup, now))) return null;
  const name = backupFileName(now);
  const json = JSON.stringify(buildBackup(getData, now), null, 2);
  const directory = await writeToBestDirectory(`${FOLDER}/${name}`, json);
  await pruneOld(directory);
  setData('meta', { ...meta, lastAutoBackup: now.toISOString(), lastBackupFile: `${directory}/${FOLDER}/${name}` });
  return name;
}

export async function exportBackup() {
  const now = new Date();
  const name = backupFileName(now);
  await shareJsonFile(name, JSON.stringify(buildBackup(getData, now), null, 2), 'Mizan backup');
  return name;
}

// On the phone: share sheet (save to Files, Drive, WhatsApp...). In the browser: download.
export async function shareJsonFile(name, json, title) {
  if (isNative()) {
    const { Filesystem, Directory, Encoding } = await fs();
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { Share } = await import('@capacitor/share');
    await Share.share({ title, files: [uri] });
  } else {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

export { parseBackup };

// Full Assist backups replace every app. A Second Look backup replaces only Reflect.
export function restoreBackup(parsed) {
  if (!parsed.ok) return parsed;
  const keys = parsed.partial ? Object.keys(parsed.apps) : APP_KEYS;
  for (const key of keys) {
    setData(key, { ...DEFAULTS[key], ...(parsed.apps[key] || {}) });
  }
  return parsed;
}
