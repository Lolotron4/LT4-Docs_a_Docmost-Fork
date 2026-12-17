// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// OAuth 2 für Dropbox, OneDrive und Google Drive: Anmelde-Adresse, Code gegen
// Tokens tauschen, Zugriffstoken per Refresh-Token erneuern.
import { ExternalStorageError, TargetConfig, failOn, xfetch } from './types';

export type OAuthType = 'dropbox' | 'onedrive' | 'gdrive';

interface OAuthEndpoints {
  authorize: string;
  token: string;
  scope?: string;
  extra?: Record<string, string>;
}

export const OAUTH: Record<OAuthType, OAuthEndpoints> = {
  dropbox: {
    authorize: 'https://www.dropbox.com/oauth2/authorize',
    token: 'https://api.dropboxapi.com/oauth2/token',
    extra: { token_access_type: 'offline' },
  },
  onedrive: {
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'offline_access Files.ReadWrite User.Read',
    extra: { response_mode: 'query', prompt: 'select_account' },
  },
  gdrive: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/drive.file',
    extra: { access_type: 'offline', prompt: 'consent' },
  },
};

export function buildAuthorizeUrl(
  type: OAuthType,
  clientId: string,
  redirectUri: string,
  state: string,
): string {
  const ep = OAUTH[type];
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
    ...(ep.scope ? { scope: ep.scope } : {}),
    ...(ep.extra ?? {}),
  });
  return `${ep.authorize}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

async function tokenRequest(type: OAuthType, body: Record<string, string>): Promise<TokenResponse> {
  const ep = OAUTH[type];
  const res = await xfetch(ep.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) await failOn(res, 'Anmeldung beim Anbieter');
  return (await res.json()) as TokenResponse;
}

export async function exchangeCode(
  type: OAuthType,
  cfg: TargetConfig,
  code: string,
  redirectUri: string,
): Promise<TokenResponse> {
  return tokenRequest(type, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: cfg.clientId ?? '',
    client_secret: cfg.clientSecret ?? '',
    ...(OAUTH[type].scope && type === 'onedrive' ? { scope: OAUTH[type].scope! } : {}),
  });
}

/**
 * Hält ein Zugriffstoken frisch. onRotate speichert ein neues Refresh-Token
 * (Microsoft gibt bei jeder Erneuerung ein neues aus).
 */
export class TokenKeeper {
  private token: string | null = null;
  private expiresAt = 0;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly type: OAuthType,
    private readonly cfg: TargetConfig,
    private readonly onRotate?: (refreshToken: string) => void,
  ) {
    if (!cfg.clientId || !cfg.clientSecret) {
      throw new ExternalStorageError('App-Schlüssel (Client-ID/Secret) fehlen', false);
    }
  }

  get connected() {
    return !!this.cfg.refreshToken;
  }

  async get(): Promise<string> {
    if (!this.cfg.refreshToken) {
      throw new ExternalStorageError('Noch nicht mit dem Konto verbunden');
    }
    if (this.token && Date.now() < this.expiresAt - 60_000) return this.token;
    if (!this.pending) {
      this.pending = tokenRequest(this.type, {
        grant_type: 'refresh_token',
        refresh_token: this.cfg.refreshToken,
        client_id: this.cfg.clientId!,
        client_secret: this.cfg.clientSecret!,
        ...(this.type === 'onedrive' ? { scope: OAUTH.onedrive.scope! } : {}),
      })
        .then((t) => {
          this.token = t.access_token;
          this.expiresAt = Date.now() + (t.expires_in ?? 3600) * 1000;
          if (t.refresh_token && t.refresh_token !== this.cfg.refreshToken) {
            this.cfg.refreshToken = t.refresh_token;
            this.onRotate?.(t.refresh_token);
          }
          return t.access_token;
        })
        .finally(() => {
          this.pending = null;
        });
    }
    return this.pending;
  }

  /** Nach 401: Token verwerfen, damit das nächste get() erneuert. */
  invalidate() {
    this.token = null;
  }
}
