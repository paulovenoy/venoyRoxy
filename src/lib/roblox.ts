import { z } from 'zod';

const userId = z.number().int().positive();
const matches = z.object({ data: z.array(z.object({ id: userId })) });
const userProfile = z.object({
  id: userId,
  name: z.string(),
  displayName: z.string(),
  description: z.string().optional(),
  created: z.iso.datetime({ offset: true }),
  isBanned: z.boolean(),
  hasVerifiedBadge: z.boolean().optional(),
});

export type RobloxProfile = z.infer<typeof userProfile> & { url: string };
export type RobloxLookup =
  | { status: 'found'; profile: RobloxProfile }
  | { status: 'invalid' | 'missing' | 'limited' | 'unavailable' };

export const robloxLookupMessages = {
  invalid: 'Informe o @username, o ID numérico ou o link do perfil do Roblox.',
  missing: 'Nenhum perfil público foi encontrado. Confira o @username ou ID e tente de novo.',
  limited: 'O Roblox limitou as consultas por enquanto. Tente novamente em instantes.',
  unavailable: 'O Roblox não respondeu à consulta. Tente novamente em instantes.',
} satisfies Record<Exclude<RobloxLookup['status'], 'found'>, string>;

function parseQuery(query: string): { id: string } | { username: string } | null {
  const input = query.trim();
  const profileLink = /^(?:https:\/\/)?(?:www\.)?roblox\.com\/users\/([1-9]\d{0,15})\/profile\/?(?:[?#][^\s]*)?$/i.exec(input);
  const id = profileLink?.[1] ?? (/^[1-9]\d{0,15}$/.test(input) ? input : undefined);
  if (id) return Number.isSafeInteger(Number(id)) ? { id } : null;

  const username = input.replace(/^@/, '');
  if (!/^[a-z0-9_]{3,20}$/i.test(username)) return null;
  return { username };
}

export async function lookupRobloxProfile(query: string, request = fetch): Promise<RobloxLookup> {
  const target = parseQuery(query);
  if (!target) return { status: 'invalid' };

  const signal = AbortSignal.timeout(6000);
  const options = { signal, redirect: 'error' } as const;
  try {
    let id: string;
    if ('id' in target) {
      id = target.id;
    } else {
      const response = await request('https://users.roblox.com/v1/usernames/users', {
        ...options,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernames: [target.username], excludeBannedUsers: false }),
      });
      if (response.status === 429) return { status: 'limited' };
      if (!response.ok) return { status: 'unavailable' };
      const match = matches.parse(await response.json()).data[0];
      if (!match) return { status: 'missing' };
      id = String(match.id);
    }

    const response = await request(`https://users.roblox.com/v1/users/${id}`, options);
    if (response.status === 404) return { status: 'missing' };
    if (response.status === 429) return { status: 'limited' };
    if (!response.ok) return { status: 'unavailable' };
    const profile = userProfile.parse(await response.json());
    return { status: 'found', profile: { ...profile, url: `https://www.roblox.com/users/${profile.id}/profile` } };
  } catch {
    return { status: 'unavailable' };
  }
}
