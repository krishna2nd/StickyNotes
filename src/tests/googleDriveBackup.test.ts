import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DRIVE_BACKUP_FILENAME,
  SCOPES,
  buildExtensionAuthUrl,
  parseOAuthRedirectHash,
  shouldRunDailyBackup,
} from '../services/googleDriveBackup';
import { getLocalDateKey } from '../utils/search';

describe('googleDriveBackup helpers', () => {
  it('builds a valid MV3 launchWebAuthFlow OAuth URL without remote script loaders', () => {
    const authUrl = buildExtensionAuthUrl(
      'client-123.apps.googleusercontent.com',
      'https://abcdefghijklmnop.chromiumapp.org/',
    );
    const parsed = new URL(authUrl);
    expect(parsed.origin + parsed.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(parsed.searchParams.get('client_id')).toBe('client-123.apps.googleusercontent.com');
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://abcdefghijklmnop.chromiumapp.org/');
    expect(parsed.searchParams.get('response_type')).toBe('token');
    expect(parsed.searchParams.get('scope')).toBe(SCOPES.join(' '));
  });

  it('parses access_token and OAuth errors from extension redirect URLs', () => {
    const success = parseOAuthRedirectHash(
      'https://abcdefghijklmnop.chromiumapp.org/#access_token=ya29.test_token&token_type=Bearer&expires_in=3599',
    );
    expect(success).toEqual({
      accessToken: 'ya29.test_token',
      error: null,
      errorDescription: null,
    });

    const failure = parseOAuthRedirectHash(
      'https://abcdefghijklmnop.chromiumapp.org/?error=redirect_uri_mismatch&error_description=Bad+URI',
    );
    expect(failure).toEqual({
      accessToken: null,
      error: 'redirect_uri_mismatch',
      errorDescription: 'Bad URI',
    });
  });

  it('determines daily backup eligibility once per calendar day', () => {
    const now = new Date(2026, 11, 18, 10, 30).getTime();
    const today = getLocalDateKey(now);

    expect(
      shouldRunDailyBackup(
        {
          googleDriveConnected: false,
          googleDriveAutoDailyBackup: true,
          lastDriveBackupDate: null,
        },
        now,
      ),
    ).toBe(false);

    expect(
      shouldRunDailyBackup(
        {
          googleDriveConnected: true,
          googleDriveAutoDailyBackup: true,
          lastDriveBackupDate: null,
        },
        now,
      ),
    ).toBe(true);

    expect(
      shouldRunDailyBackup(
        {
          googleDriveConnected: true,
          googleDriveAutoDailyBackup: true,
          lastDriveBackupDate: today,
        },
        now,
      ),
    ).toBe(false);

    expect(DEFAULT_DRIVE_BACKUP_FILENAME).toBe('stickydiary-backup.zip');
  });
});
