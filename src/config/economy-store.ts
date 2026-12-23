import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { EconomyProfile } from '../types.js';

interface EconomyDatabase {
  profiles: Record<string, EconomyProfile>;
}

export class EconomyStore {
  private data: EconomyDatabase = { profiles: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<EconomyDatabase>;
      this.data = { profiles: parsed.profiles ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  private makeKey(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  public getProfile(guildId: string, userId: string): EconomyProfile {
    const key = this.makeKey(guildId, userId);
    const existing = this.data.profiles[key];
    if (existing) return structuredClone(existing);

    return {
      userId,
      guildId,
      balance: 0,
      lastDaily: '',
      dailyStreak: 0,
      lastWork: '',
      lastRob: '',
    };
  }

  public getBalance(guildId: string, userId: string): number {
    return this.getProfile(guildId, userId).balance;
  }

  public async addCoins(guildId: string, userId: string, amount: number): Promise<number> {
    const key = this.makeKey(guildId, userId);
    const profile = this.getProfile(guildId, userId);
    profile.balance = Math.max(0, profile.balance + amount);
    this.data.profiles[key] = profile;
    await this.persist();
    return profile.balance;
  }

  public async removeCoins(guildId: string, userId: string, amount: number): Promise<number> {
    return this.addCoins(guildId, userId, -amount);
  }

  public async transferCoins(guildId: string, senderId: string, receiverId: string, amount: number) {
    const sender = this.getProfile(guildId, senderId);
    if (senderId === receiverId || !Number.isSafeInteger(amount) || amount <= 0 || sender.balance < amount) {
      return { transferred: false, balance: sender.balance };
    }

    const receiver = this.getProfile(guildId, receiverId);
    sender.balance -= amount;
    receiver.balance += amount;
    this.data.profiles[this.makeKey(guildId, senderId)] = sender;
    this.data.profiles[this.makeKey(guildId, receiverId)] = receiver;
    await this.persist();
    return { transferred: true, balance: sender.balance };
  }

  public async updateProfile(
    guildId: string,
    userId: string,
    updater: (current: EconomyProfile) => EconomyProfile,
  ): Promise<EconomyProfile> {
    const key = this.makeKey(guildId, userId);
    const current = this.getProfile(guildId, userId);
    const updated = updater(current);
    this.data.profiles[key] = updated;
    await this.persist();
    return structuredClone(updated);
  }

  public getLeaderboard(guildId: string, limit = 10): EconomyProfile[] {
    return Object.values(this.data.profiles)
      .filter((p) => p.guildId === guildId && p.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, limit)
      .map((p) => structuredClone(p));
  }

  private async persist(): Promise<void> {
    this.writeQueue = this.writeQueue.catch(() => undefined).then(async () => {
      const tempPath = `${this.filePath}.tmp`;
      const serialized = `${JSON.stringify(this.data, null, 2)}\n`;
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, this.filePath);
    });
    await this.writeQueue;
  }
}
