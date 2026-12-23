import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { logger } from '../lib/logger.js';

export interface LevelData {
  userId: string;
  guildId: string;
  xp: number;
  level: number;
  totalMessages: number;
  lastXpGain: number;
}

export function xpForNextLevel(level: number): number {
  return 50 * Math.pow(level, 2) + 50 * level;
}

export function getLevelFromXp(xp: number): number {
  let level = 0;
  while (xp >= xpForNextLevel(level + 1)) {
    level++;
  }
  return level;
}

export class LevelStore {
  private data: Map<string, LevelData> = new Map();
  private writes: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async init(): Promise<void> {
    try {
      const content = await readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(content) as LevelData[];
      for (const item of parsed) {
        this.data.set(`${item.guildId}:${item.userId}`, item);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.save();
    }
  }

  private async save(): Promise<void> {
    try {
      await mkdir(dirname(this.filePath), { recursive: true });
      const array = Array.from(this.data.values());
      const temporary = this.filePath + '.tmp';
      await writeFile(temporary, JSON.stringify(array, null, 2), 'utf-8');
      await rename(temporary, this.filePath);
    } catch (error) {
      logger.error('Erro ao salvar dados de level.', error);
    }
  }

  get(guildId: string, userId: string): LevelData {
    const key = `${guildId}:${userId}`;
    return (
      this.data.get(key) ?? {
        userId,
        guildId,
        xp: 0,
        level: 0,
        totalMessages: 0,
        lastXpGain: 0,
      }
    );
  }

  async addXp(
    guildId: string,
    userId: string,
    amount: number,
  ): Promise<{ data: LevelData; leveledUp: boolean; oldLevel: number; newLevel: number }> {
    const key = `${guildId}:${userId}`;
    const current = this.get(guildId, userId);

    const oldLevel = current.level;
    const newXp = current.xp + amount;
    const newLevel = getLevelFromXp(newXp);
    const leveledUp = newLevel > oldLevel;

    const updated: LevelData = {
      ...current,
      xp: newXp,
      level: newLevel,
      totalMessages: current.totalMessages + 1,
      lastXpGain: Date.now(),
    };

    this.data.set(key, updated);
    this.writes = this.writes.then(() => this.save());
    await this.writes;

    return { data: updated, leveledUp, oldLevel, newLevel };
  }

  private rankedMembers(guildId: string): LevelData[] {
    return Array.from(this.data.values())
      .filter((item) => item.guildId === guildId && item.xp > 0)
      .sort((a, b) => b.xp - a.xp || a.userId.localeCompare(b.userId));
  }

  getLeaderboardPage(guildId: string, requestedPage: number, pageSize: number) {
    const members = this.rankedMembers(guildId);
    const pageCount = Math.max(1, Math.ceil(members.length / pageSize));
    const page = Math.max(1, Math.min(pageCount, requestedPage));
    const start = (page - 1) * pageSize;
    return { rows: members.slice(start, start + pageSize), page, pageCount };
  }

  getUserRank(guildId: string, userId: string): number | undefined {
    const index = this.rankedMembers(guildId).findIndex((item) => item.userId === userId);
    return index < 0 ? undefined : index + 1;
  }
}
