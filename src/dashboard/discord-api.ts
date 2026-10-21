import type {
  DiscordOAuthGuild,
  DiscordOAuthUser,
} from '../types.js';

const DISCORD_API = 'https://discord.com/api/v10';

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface DiscordTokenPayload {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: 'Bearer';
  scope: string;
}

async function discordRequest<T>(
  path: string,
  accessToken: string,
): Promise<T> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discord API ${response.status}: ${text.slice(0, 500)}`);
  }

  return (await response.json()) as T;
}

async function tokenRequest(body: URLSearchParams): Promise<OAuthTokens> {
  const response = await fetch(`${DISCORD_API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha no OAuth2 do Discord (${response.status}): ${text.slice(0, 500)}`);
  }

  const payload = (await response.json()) as DiscordTokenPayload;
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresIn: payload.expires_in,
  };
}

export function exchangeAuthorizationCode(options: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<OAuthTokens> {
  return tokenRequest(
    new URLSearchParams({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      grant_type: 'authorization_code',
      code: options.code,
      redirect_uri: options.redirectUri,
    }),
  );
}

export function refreshAuthorizationToken(options: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<OAuthTokens> {
  return tokenRequest(
    new URLSearchParams({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: options.refreshToken,
    }),
  );
}

export function fetchCurrentUser(accessToken: string): Promise<DiscordOAuthUser> {
  return discordRequest<DiscordOAuthUser>('/users/@me', accessToken);
}

export function fetchCurrentUserGuilds(
  accessToken: string,
): Promise<DiscordOAuthGuild[]> {
  return discordRequest<DiscordOAuthGuild[]>('/users/@me/guilds?limit=200', accessToken);
}

export async function addGuildMember(options: {
  guildId: string;
  userId: string;
  botToken: string;
  userAccessToken: string;
}): Promise<{ added: boolean; alreadyInGuild: boolean; error?: string }> {
  const response = await fetch(`${DISCORD_API}/guilds/${options.guildId}/members/${options.userId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${options.botToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ access_token: options.userAccessToken }),
  });

  if (response.status === 201) {
    return { added: true, alreadyInGuild: false };
  } else if (response.status === 204) {
    return { added: false, alreadyInGuild: true };
  } else {
    const text = await response.text();
    return { added: false, alreadyInGuild: false, error: `HTTP ${response.status}: ${text.slice(0, 200)}` };
  }
}
