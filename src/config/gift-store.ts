import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { GiftData } from '../types.js';

interface GiftDatabase {
  gifts: Record<string, GiftData>;
}

export class GiftStore {
  private data: GiftDatabase = { gifts: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<GiftDatabase>;
      this.data = { gifts: parsed.gifts ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  public async createGift(
    guildId: string,
    amount: number,
    customCode?: string,
    maxUses = 1,
  ): Promise<GiftData> {
    const id = randomBytes(8).toString('hex');
    const code = (customCode || `ROXY-${randomBytes(4).toString('hex')}`).toUpperCase();

    const giftData: GiftData = {
      id,
      guildId,
      code,
      amount,
      maxUses,
      usedCount: 0,
      usedBy: [],
      createdAt: new Date().toISOString(),
    };

    this.data.gifts[id] = structuredClone(giftData);
    await this.persist();
    return structuredClone(giftData);
  }

  public findByCode(guildId: string, code: string): GiftData | undefined {
    const gift = Object.values(this.data.gifts).find(
      (g) => g.guildId === guildId && g.code.toUpperCase() === code.toUpperCase(),
    );
    return gift ? structuredClone(gift) : undefined;
  }

  public async redeemGift(giftId: string, userId: string): Promise<boolean> {
    const gift = this.data.gifts[giftId];
    if (!gift) return false;
    if (gift.maxUses > 0 && gift.usedCount >= gift.maxUses) return false;
    if (gift.usedBy.includes(userId)) return false;

    gift.usedCount++;
    gift.usedBy.push(userId);
    await this.persist();
    return true;
  }

  public listByGuild(guildId: string): GiftData[] {
    return Object.values(this.data.gifts)
      .filter((g) => g.guildId === guildId)
      .map((g) => structuredClone(g));
  }

  public async deleteGift(giftId: string): Promise<boolean> {
    if (!this.data.gifts[giftId]) return false;
    delete this.data.gifts[giftId];
    await this.persist();
    return true;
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
