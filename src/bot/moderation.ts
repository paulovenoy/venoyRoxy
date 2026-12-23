import { DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
import type { Guild, GuildMember } from 'discord.js';

export async function fetchModerationTarget(guild: Guild, userId: string): Promise<GuildMember | null> {
  try {
    return await guild.members.fetch({ user: userId, force: true });
  } catch (error) {
    if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) return null;
    throw error;
  }
}

export async function moderationTargetError(
  guild: Guild, actorId: string, targetId: string, target: GuildMember | null,
): Promise<string | undefined> {
  if (targetId === actorId || targetId === guild.client.user.id || targetId === guild.ownerId) {
    return 'Escolha outro membro. Você, a Roxy e o dono do servidor não podem ser alvo dessa ação.';
  }
  if (!target || actorId === guild.ownerId) return;

  const actor = await guild.members.fetch({ user: actorId, force: true });
  if (actor.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    return 'Seu cargo precisa estar acima do cargo mais alto do membro.';
  }
}
