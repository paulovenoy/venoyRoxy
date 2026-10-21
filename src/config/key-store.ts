import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { KeyData } from '../types.js';

interface KeyDatabase {
  keys: Record<string, KeyData>;
}

export class KeyStore {
  private data: KeyDatabase = { keys: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<KeyDatabase>;
      this.data = { keys: parsed.keys ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  public async createKey(
    guildId: string,
    roleId: string,
    customCode?: string,
    maxUses = 1,
  ): Promise<KeyData> {
    const id = randomBytes(8).toString('hex');
    const code = (customCode || `KEY-${randomBytes(4).toString('hex')}`).toUpperCase();

    const keyData: KeyData = {
      id,
      guildId,
      code,
      roleId,
      maxUses,
      usedCount: 0,
      usedBy: [],
      createdAt: new Date().toISOString(),
    };

    this.data.keys[id] = structuredClone(keyData);
    await this.persist();
    return structuredClone(keyData);
  }

  public findByCode(guildId: string, code: string): KeyData | undefined {
    const key = Object.values(this.data.keys).find(
      (k) => k.guildId === guildId && k.code.toUpperCase() === code.toUpperCase(),
    );
    return key ? structuredClone(key) : undefined;
  }

  public async redeemKey(keyId: string, userId: string): Promise<boolean> {
    const key = this.data.keys[keyId];
    if (!key) return false;
    if (key.maxUses > 0 && key.usedCount >= key.maxUses) return false;
    if (key.usedBy.includes(userId)) return false;

    key.usedCount++;
    key.usedBy.push(userId);
    await this.persist();
    return true;
  }

  public listByGuild(guildId: string): KeyData[] {
    return Object.values(this.data.keys)
      .filter((k) => k.guildId === guildId)
      .map((k) => structuredClone(k));
  }

  public async deleteKey(keyId: string): Promise<boolean> {
    if (!this.data.keys[keyId]) return false;
    delete this.data.keys[keyId];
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
