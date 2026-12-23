import { PermissionFlagsBits } from 'discord.js';
import type { GuildMember, Role } from 'discord.js';
import { xpRankAt } from '../config/xp-ranks.js';
import type { ConfigStore } from '../config/store.js';
import type { LevelStore } from '../config/level-store.js';

export function usableXpRole(role: Role): boolean {
  return role.editable && !role.managed && role.id !== role.guild.id && role.permissions.bitfield === 0n;
}

type RoleResult = 'updated' | 'already' | 'disabled' | 'blocked';
const pending = new Map<string, Promise<RoleResult>>();

async function apply(member: GuildMember, settings: ConfigStore, levels: LevelStore): Promise<RoleResult> {
  if (member.user.bot) return 'already';
  const config = settings.get(member.guild.id);
  if (!config.xpRoles.enabled || !config.levelSystem.enabled) return 'disabled';

  const target = xpRankAt(config.xpRoles.ranks, levels.get(member.guild.id, member.id).level);
  const wanted = target?.roleId ? member.guild.roles.cache.get(target.roleId) : undefined;
  const tracked = new Set(config.xpRoles.ranks.map(({ roleId }) => roleId).filter(Boolean));
  const obsolete = [...member.roles.cache.values()].filter((role) => role.id !== wanted?.id && tracked.has(role.id));
  if (!wanted || !usableXpRole(wanted) || obsolete.some((role) => !usableXpRole(role))) return 'blocked';
  if (member.roles.cache.has(wanted.id) && obsolete.length === 0) return 'already';
  if (!member.guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles) || !member.manageable) return 'blocked';

  const reason = 'Progressão de XP da Roxy';
  if (!member.roles.cache.has(wanted.id)) await member.roles.add(wanted.id, reason);
  for (const role of obsolete) await member.roles.remove(role.id, reason);
  return 'updated';
}

export async function syncXpRole(member: GuildMember, settings: ConfigStore, levels: LevelStore): Promise<RoleResult> {
  const key = member.guild.id + ':' + member.id;
  const previous = pending.get(key);
  const next = (previous?.catch(() => undefined) ?? Promise.resolve()).then(() =>
    apply(member.guild.members.cache.get(member.id) ?? member, settings, levels),
  );
  pending.set(key, next);
  try {
    return await next;
  } finally {
    if (pending.get(key) === next) pending.delete(key);
  }
}
