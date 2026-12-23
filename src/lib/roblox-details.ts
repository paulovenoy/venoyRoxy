import { z } from 'zod';

const id = z.number().int().positive();
const page = <T extends z.ZodType>(entry: T) => z.object({
  data: z.array(entry),
  nextPageCursor: z.string().nullish(),
  previousPageCursor: z.string().nullish(),
});

const thumbnail = z.object({
  data: z.array(z.object({ targetId: id, state: z.string(), imageUrl: z.string().nullish() })),
});
const count = z.object({ count: z.number().int().nonnegative() });
const gamePage = page(z.object({
  id,
  name: z.string(),
  rootPlace: z.object({ id }).nullish(),
  placeVisits: z.number().nonnegative().optional(),
}));
const inventoryPage = page(z.object({
  assetId: id, name: z.string(), assetType: z.string(),
}));
const collectiblePage = page(z.object({
  assetId: id, userAssetId: id, name: z.string(), serialNumber: z.number().nullish(),
}));
const outfit = z.object({
  assets: z.array(z.object({ id, name: z.string(), assetType: z.object({ name: z.string() }).optional() })),
});
const groups = z.object({ data: z.array(z.object({
  group: z.object({ id, name: z.string() }),
  role: z.object({ name: z.string() }),
})) });

export class RobloxDetailsError extends Error {
  constructor(public readonly status?: number) {
    super('Dados indisponíveis no Roblox.');
  }
}

async function read<T>(url: string, schema: z.ZodType<T>, request: typeof fetch): Promise<T> {
  const response = await request(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
  if (!response.ok) throw new RobloxDetailsError(response.status);
  return schema.parse(await response.json());
}

function imageUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (url.hostname === 'rbxcdn.com' || url.hostname.endsWith('.rbxcdn.com'))) {
      return url.href;
    }
  } catch {
    return undefined;
  }
}

async function avatarImage(id: number, headshot: boolean, request: typeof fetch) {
  const category = headshot ? 'avatar-headshot' : 'avatar';
  const size = headshot ? '150x150' : '420x420';
  const result = await read(
    `https://thumbnails.roblox.com/v1/users/${category}?userIds=${id}&size=${size}&format=Png&isCircular=false`,
    thumbnail, request,
  );
  return imageUrl(result.data.find((item) => item.targetId === id && item.state === 'Completed')?.imageUrl);
}

export async function robloxSummary(id: number, request = fetch) {
  const social = (path: string) => read(`https://friends.roblox.com/v1/users/${id}/${path}/count`, count, request)
    .then((data) => data.count, () => undefined);
  const [headshot, friends, followers, following] = await Promise.all([
    avatarImage(id, true, request).catch(() => undefined),
    social('friends'), social('followers'), social('followings'),
  ]);
  return { headshot, friends, followers, following };
}

export async function robloxAvatar(id: number, request = fetch) {
  const [image, worn] = await Promise.all([
    avatarImage(id, false, request).catch(() => undefined),
    read(`https://avatar.roblox.com/v1/users/${id}/avatar`, outfit, request).catch(() => undefined),
  ]);
  return { image, worn: worn?.assets };
}

export async function robloxGames(id: number, favorite: boolean, cursor?: string, request = fetch) {
  const params = new URLSearchParams({ limit: '10', sortOrder: 'Desc' });
  if (cursor) params.set('cursor', cursor);
  if (!favorite) params.set('accessFilter', 'Public');
  const path = favorite ? 'favorite/games' : 'games';
  return read(`https://games.roblox.com/v2/users/${id}/${path}?${params}`, gamePage, request);
}

const avatarTypes = [
  'Hat', 'HairAccessory', 'FaceAccessory', 'NeckAccessory', 'ShoulderAccessory', 'FrontAccessory',
  'BackAccessory', 'WaistAccessory', 'Shirt', 'Pants', 'TShirt', 'JacketAccessory', 'ShirtAccessory',
  'PantsAccessory', 'SweaterAccessory', 'ShortsAccessory', 'DressSkirtAccessory',
  'LeftShoeAccessory', 'RightShoeAccessory', 'Face', 'Head', 'DynamicHead', 'EmoteAnimation',
];

export async function robloxCollection(id: number, collectibles: boolean, cursor?: string, request = fetch) {
  const host = 'https://inventory.roblox.com';
  const visibility = await read(`${host}/v1/users/${id}/can-view-inventory`, z.object({ canView: z.boolean() }), request);
  if (!visibility.canView) return { status: 'private' as const };

  const params = new URLSearchParams({ limit: '10', sortOrder: 'Desc' });
  if (cursor) params.set('cursor', cursor);
  const path = collectibles ? `/v1/users/${id}/assets/collectibles` : `/v2/users/${id}/inventory`;
  if (!collectibles) params.set('assetTypes', avatarTypes.join(','));
  if (collectibles) {
    const result = await read(`${host}${path}?${params}`, collectiblePage, request);
    return { status: 'public' as const, ...result, data: result.data.map((item) => ({
      id: item.assetId, name: item.name, detail: item.serialNumber ? `Série #${item.serialNumber}` : 'Colecionável',
    })) };
  }
  const result = await read(`${host}${path}?${params}`, inventoryPage, request);
  return { status: 'public' as const, ...result, data: result.data.map((item) => ({
    id: item.assetId, name: item.name, detail: item.assetType,
  })) };
}

export async function robloxGroups(id: number, request = fetch) {
  const result = await read(`https://groups.roblox.com/v2/users/${id}/groups/roles`, groups, request);
  return result.data;
}
