import type { HexColor } from '../types.js';

export const levelsTitle = '────✦ LEVELS';
export const maxDisplayedLevel = 120;

export interface XpRank {
  minLevel: number;
  name: string;
  color: HexColor;
  roleId?: string;
}

export interface XpRoleSettings {
  enabled: boolean;
  separatorId?: string;
  panel?: { channelId: string; messageId: string };
  ranks: XpRank[];
}

const palette: ReadonlyArray<readonly [string, HexColor]> = [
  ['Iniciante', '#94A3B8'],
  ['Recruta', '#4ADE80'],
  ['Aprendiz', '#34D399'],
  ['Explorador', '#22D3EE'],
  ['Aventureiro', '#38BDF8'],
  ['Veterano', '#60A5FA'],
  ['Especialista', '#818CF8'],
  ['Lenda', '#A78BFA'],
  ['Mestre', '#C084FC'],
  ['Elite', '#F472B6'],
  ['Imperador', '#FB923C'],
  ['Al Capone', '#FACC15'],
];

export function defaultXpRoles(): XpRoleSettings {
  return {
    enabled: false,
    ranks: palette.map(([name, color], i) => ({ name, color, minLevel: i === 0 ? 0 : i * 10 + 1 })),
  };
}

export function xpRankAt(ranks: readonly XpRank[], actualLevel: number): XpRank | undefined {
  return ranks.findLast(({ minLevel }) => minLevel <= actualLevel);
}

export function rankLabel(ranks: readonly XpRank[], index: number): string {
  const current = ranks[index]!;
  const upper = ranks[index + 1] ? ranks[index + 1]!.minLevel - 1 : maxDisplayedLevel;
  return `${current.name} (${current.minLevel}–${upper})`;
}
