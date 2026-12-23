import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type {
  DiscordOAuthGuild,
  DiscordOAuthUser,
} from '../types.js';

export interface FlashMessage {
  type: 'success' | 'error';
  text: string;
}

export interface DashboardSession {
  csrfToken: string;
  oauthState?: string;
  afterLogin?: string;
  verifyState?: string;
  user?: DiscordOAuthUser;
  guilds?: DiscordOAuthGuild[];
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: number;
  flash?: FlashMessage;
}

interface StoredSession {
  value: DashboardSession;
  expiresAt: number;
}

declare global {
  namespace Express {
    interface Request {
      dashboardSession: DashboardSession;
      dashboardSessionId: string;
    }
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  return Object.fromEntries(
    header.split(';').map((part) => {
      const [rawName, ...rawValue] = part.trim().split('=');
      try {
        return [decodeURIComponent(rawName ?? ''), decodeURIComponent(rawValue.join('='))];
      } catch {
        return [rawName ?? '', rawValue.join('=')];
      }
    }),
  );
}

export class SessionManager {
  private readonly sessions = new Map<string, StoredSession>();
  private readonly cookieName = 'discord_dashboard_sid';
  private readonly maxAgeMs = 8 * 60 * 60 * 1000;

  public constructor(
    private readonly secret: string,
    private readonly secureCookie: boolean,
  ) {
    const timer = setInterval(() => this.cleanup(), 15 * 60 * 1000);
    timer.unref();
  }

  public middleware(): RequestHandler {
    return (req: Request, res: Response, next: NextFunction) => {
      const cookies = parseCookies(req.headers.cookie);
      const signedId = cookies[this.cookieName];
      const sessionId = signedId ? this.verifySignedId(signedId) : null;
      let stored = sessionId ? this.sessions.get(sessionId) : undefined;

      if (!stored || stored.expiresAt <= Date.now()) {
        if (sessionId) this.sessions.delete(sessionId);
        const newId = randomBytes(32).toString('hex');
        stored = {
          value: { csrfToken: randomBytes(24).toString('hex') },
          expiresAt: Date.now() + this.maxAgeMs,
        };
        this.sessions.set(newId, stored);
        req.dashboardSessionId = newId;
        this.setCookie(res, newId);
      } else {
        stored.expiresAt = Date.now() + this.maxAgeMs;
        req.dashboardSessionId = sessionId!;
        this.setCookie(res, sessionId!);
      }

      req.dashboardSession = stored.value;
      next();
    };
  }

  public rotate(req: Request, res: Response): void {
    this.sessions.delete(req.dashboardSessionId);
    const id = randomBytes(32).toString('hex');
    req.dashboardSessionId = id;
    req.dashboardSession = { csrfToken: randomBytes(24).toString('hex') };
    this.sessions.set(id, { value: req.dashboardSession, expiresAt: Date.now() + this.maxAgeMs });
    this.setCookie(res, id);
  }

  public destroy(req: Request, res: Response): void {
    this.sessions.delete(req.dashboardSessionId);
    const secure = this.secureCookie ? '; Secure' : '';
    res.append(
      'Set-Cookie',
      `${this.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
    );
  }

  private sign(sessionId: string): string {
    return createHmac('sha256', this.secret).update(sessionId).digest('hex');
  }

  private verifySignedId(value: string): string | null {
    const separator = value.lastIndexOf('.');
    if (separator <= 0) return null;
    const id = value.slice(0, separator);
    const receivedSignature = value.slice(separator + 1);
    const expectedSignature = this.sign(id);

    const received = Buffer.from(receivedSignature);
    const expected = Buffer.from(expectedSignature);
    if (received.length !== expected.length) return null;
    return timingSafeEqual(received, expected) ? id : null;
  }

  private setCookie(res: Response, sessionId: string): void {
    const secure = this.secureCookie ? '; Secure' : '';
    const value = `${sessionId}.${this.sign(sessionId)}`;
    res.append(
      'Set-Cookie',
      `${this.cookieName}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(this.maxAgeMs / 1000)}${secure}`,
    );
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [id, stored] of this.sessions) {
      if (stored.expiresAt <= now) this.sessions.delete(id);
    }
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.dashboardSession.user || !req.dashboardSession.accessToken) {
    if (req.method === 'GET' && /^\/dashboard(?:\/|$)/.test(req.path)) req.dashboardSession.afterLogin = req.path;
    res.redirect('/login');
    return;
  }
  next();
}

export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const token = typeof req.body?._csrf === 'string' ? req.body._csrf : '';
  if (!token || token !== req.dashboardSession.csrfToken) {
    res.status(403).send('Token CSRF inválido. Atualize a página e tente novamente.');
    return;
  }
  next();
}
