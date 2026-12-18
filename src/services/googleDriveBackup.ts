import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { StickyDiaryDatabase } from '../db/database';
import { SettingsRepo } from '../db/repositories';
import type { AppSettings } from '../types/models';
import { createStickyDiaryZipBlob } from '../utils/exportImport';
import { getLocalDateKey } from '../utils/search';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const DEFAULT_DRIVE_BACKUP_FILENAME = 'stickydiary-backup.zip';

let cachedAccessToken: string | null = null;
let isSigningIn = false;
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

function getFirebaseAuth(): Auth {
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
  }
  return firebaseAuth;
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export class DriveAuthExpiredError extends Error {
  readonly status = 401;
  constructor(message = 'Google Drive session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const auth = getFirebaseAuth();
  const provider = createGoogleProvider();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive authorization did not return an access token.');
    }
    cachedAccessToken = credential.accessToken;
    await SettingsRepo.update({
      googleDriveConnected: true,
      googleDriveEmail: result.user.email ?? null,
    });
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  const auth = getFirebaseAuth();
  cachedAccessToken = null;
  await auth.signOut();
  await SettingsRepo.update({
    googleDriveConnected: false,
    googleDriveEmail: null,
  });
}

export function shouldRunDailyBackup(
  settings: Pick<
    AppSettings,
    'googleDriveConnected' | 'googleDriveAutoDailyBackup' | 'lastDriveBackupDate'
  >,
  nowMs = Date.now(),
): boolean {
  if (!settings.googleDriveConnected || !settings.googleDriveAutoDailyBackup) {
    return false;
  }
  const todayKey = getLocalDateKey(nowMs);
  return settings.lastDriveBackupDate !== todayKey;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  blob: Blob,
  boundary: string,
): Blob {
  const delimiter = `--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const metaPart =
    `${delimiter}` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n`;
  const mediaHeader =
    `${delimiter}` +
    `Content-Type: application/zip\r\n\r\n`;

  return new Blob([metaPart, mediaHeader, blob, closeDelimiter], {
    type: `multipart/related; boundary=${boundary}`,
  });
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (response.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }
  return response;
}

export async function findDriveBackupFile(
  accessToken: string,
  fileName = DEFAULT_DRIVE_BACKUP_FILENAME,
  knownFileId?: string | null,
): Promise<DriveFileMetadata | null> {
  const escaped = fileName.replace(/'/g, "\\'");
  const query = `name = '${escaped}' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id,name,modifiedTime,size)',
    orderBy: 'modifiedTime desc',
    spaces: 'drive',
    pageSize: '10',
  });
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken,
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive lookup failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { files?: DriveFileMetadata[] };
  const files = data.files ?? [];
  if (files.length === 0) return null;
  if (knownFileId) {
    const matchedKnown = files.find((f) => f.id === knownFileId);
    if (matchedKnown) return matchedKnown;
  }
  return files[0];
}

export async function upsertDriveBackupZip(
  accessToken: string,
  zipBlob: Blob,
  fileName = DEFAULT_DRIVE_BACKUP_FILENAME,
  knownFileId?: string | null,
): Promise<DriveFileMetadata> {
  const existing = await findDriveBackupFile(accessToken, fileName, knownFileId);
  const boundary = `stickydiary_boundary_${Date.now().toString(36)}`;

  if (existing) {
    // Update the exact existing file in-place so zero duplicate backups are created
    const body = buildMultipartBody(
      {
        name: fileName,
        mimeType: 'application/zip',
        description: `StickyDiary zipped backup (updated ${new Date().toISOString()})`,
      },
      zipBlob,
      boundary,
    );
    const res = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,modifiedTime,size`,
      accessToken,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to update Google Drive backup (${res.status}): ${errText}`);
    }
    return (await res.json()) as DriveFileMetadata;
  }

  const body = buildMultipartBody(
    {
      name: fileName,
      mimeType: 'application/zip',
      description: 'StickyDiary automatic daily zipped backup',
    },
    zipBlob,
    boundary,
  );
  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to upload Google Drive backup (${res.status}): ${errText}`);
  }
  return (await res.json()) as DriveFileMetadata;
}

export async function runGoogleDriveBackup(
  database: StickyDiaryDatabase,
  settings: AppSettings,
  accessToken: string,
): Promise<DriveFileMetadata> {
  const fileName = settings.googleDriveBackupFileName || DEFAULT_DRIVE_BACKUP_FILENAME;
  const { blob } = await createStickyDiaryZipBlob(database, { scope: 'all' });
  const uploaded = await upsertDriveBackupZip(
    accessToken,
    blob,
    fileName,
    settings.googleDriveBackupFileId,
  );
  const now = Date.now();
  await SettingsRepo.update({
    googleDriveBackupFileId: uploaded.id,
    googleDriveBackupFileName: uploaded.name || fileName,
    lastDriveBackupDate: getLocalDateKey(now),
    lastDriveBackupAt: now,
  });
  return uploaded;
}

export async function downloadDriveBackupZip(
  accessToken: string,
  fileId: string,
): Promise<Blob> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken,
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to download Google Drive backup (${res.status}): ${errText}`);
  }
  return res.blob();
}

export async function deleteDriveBackupFile(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Failed to delete Google Drive backup (${res.status}): ${errText}`);
  }
  await SettingsRepo.update({
    googleDriveBackupFileId: null,
    lastDriveBackupDate: null,
    lastDriveBackupAt: null,
  });
}
