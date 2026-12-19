import firebaseConfig from '../../firebase-applet-config.json';
import type { StickyDiaryDatabase } from '../db/database';
import { SettingsRepo } from '../db/repositories';
import type { AppSettings } from '../types/models';
import { isExtensionContext } from '../utils/chromeApi';
import { createStickyDiaryZipBlob } from '../utils/exportImport';
import { getLocalDateKey } from '../utils/search';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const DEFAULT_DRIVE_BACKUP_FILENAME = 'stickydiary-backup.zip';
export const DEFAULT_OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId ?? '';
export const GCP_PROJECT_ID = firebaseConfig.projectId ?? '';

let cachedAccessToken: string | null = null;

export interface DriveUserInfo {
  email: string | null;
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

export function getExtensionRedirectUri(): string | null {
  if (isExtensionContext() && chrome.identity?.getRedirectURL) {
    return chrome.identity.getRedirectURL();
  }
  return null;
}

export function buildExtensionAuthUrl(clientId: string, redirectUri: string): string {
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('scope', SCOPES.join(' '));
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('prompt', 'select_account');
  return authUrl.toString();
}

export function parseOAuthRedirectHash(responseUrl: string): {
  accessToken: string | null;
  error: string | null;
  errorDescription: string | null;
} {
  const parsed = new URL(responseUrl);
  const hashRaw = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  const searchParams = new URLSearchParams(hashRaw || parsed.search);
  return {
    accessToken: searchParams.get('access_token'),
    error: searchParams.get('error'),
    errorDescription: searchParams.get('error_description'),
  };
}

export function initDriveAuth(): () => void {
  // No-op on mount: keeps startup free of external scripts (apis.google.com) under MV3 CSP.
  return () => {};
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { emailAddress?: string } };
    const email = data.user?.emailAddress;
    return typeof email === 'string' && email.trim() ? email.trim() : null;
  } catch {
    return null;
  }
}

async function connectViaExtensionIdentity(
  customClientId?: string | null,
): Promise<{ user: DriveUserInfo; accessToken: string }> {
  if (!chrome.identity?.launchWebAuthFlow || !chrome.identity?.getRedirectURL) {
    throw new Error(
      'Browser identity API is unavailable. Reload the extension and ensure the "identity" permission is granted.',
    );
  }
  const clientId = customClientId?.trim() || DEFAULT_OAUTH_CLIENT_ID.trim();
  if (!clientId) {
    throw new Error('Missing Google OAuth Client ID configuration.');
  }

  const redirectUri = chrome.identity.getRedirectURL();
  const authUrl = buildExtensionAuthUrl(clientId, redirectUri);

  const responseUrl = await new Promise<string>((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (callbackUrl) => {
      const runtimeErr = chrome.runtime.lastError;
      if (runtimeErr) {
        reject(
          new Error(
            runtimeErr.message ||
              `Google authorization was closed before completing. If you saw "redirect_uri_mismatch", add "${redirectUri}" to Authorized Redirect URIs in Google Cloud Console.`,
          ),
        );
        return;
      }
      if (!callbackUrl) {
        reject(new Error('Google authorization did not return a redirect URL.'));
        return;
      }
      resolve(callbackUrl);
    });
  });

  const { accessToken, error, errorDescription } = parseOAuthRedirectHash(responseUrl);
  if (error) {
    if (error === 'redirect_uri_mismatch') {
      throw new Error(
        `Error 400 redirect_uri_mismatch: Add "${redirectUri}" to Authorized Redirect URIs for OAuth client "${clientId}".`,
      );
    }
    throw new Error(errorDescription || `Google authorization failed (${error}).`);
  }
  if (!accessToken) {
    throw new Error('Google Drive authorization did not return an access token.');
  }

  cachedAccessToken = accessToken;
  const email = await fetchGoogleUserEmail(accessToken);
  await SettingsRepo.update({
    googleDriveConnected: true,
    googleDriveEmail: email,
  });
  return { user: { email }, accessToken: cachedAccessToken };
}

async function connectViaWebPopup(): Promise<{ user: DriveUserInfo; accessToken: string }> {
  const [{ getApps, initializeApp }, authMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const provider = new authMod.GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await authMod.signInWithPopup(auth, provider);
  const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Drive authorization did not return an access token.');
  }

  cachedAccessToken = credential.accessToken;
  const email = result.user.email ?? null;
  await SettingsRepo.update({
    googleDriveConnected: true,
    googleDriveEmail: email,
  });
  return { user: { email }, accessToken: cachedAccessToken };
}

export async function connectGoogleDrive(
  customClientId?: string | null,
): Promise<{ user: DriveUserInfo; accessToken: string }> {
  if (isExtensionContext()) {
    return connectViaExtensionIdentity(customClientId);
  }
  return connectViaWebPopup();
}

export async function disconnectGoogleDrive(): Promise<void> {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;

  if (isExtensionContext()) {
    if (tokenToRevoke) {
      try {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
          method: 'POST',
        });
      } catch {
        // Ignore network errors when revoking locally cached token
      }
    }
  } else {
    try {
      const [{ getApps }, authMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      if (getApps().length > 0) {
        const auth = authMod.getAuth(getApps()[0]);
        await auth.signOut();
      }
    } catch {
      // Ignore if Firebase Auth was not initialized
    }
  }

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
