import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { VerifiedUser } from '../types.js';

interface VerificationDatabase {
  users: Record<string, VerifiedUser>;
}

export class VerificationStore {
  private data: VerificationDatabase = { users: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VerificationDatabase>;
      this.data = { users: parsed.users ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  public async saveUser(user: VerifiedUser): Promise<VerifiedUser> {
    this.data.users[user.userId] = structuredClone(user);
    await this.persist();
    return structuredClone(user);
  }

  public getUser(userId: string): VerifiedUser | undefined {
    const user = this.data.users[userId];
    return user ? structuredClone(user) : undefined;
  }

  public listUsers(): VerifiedUser[] {
    return Object.values(this.data.users).sort(
      (a, b) => new Date(b.verifiedAt).getTime() - new Date(a.verifiedAt).getTime(),
    );
  }

  public async removeUser(userId: string): Promise<boolean> {
    if (!this.data.users[userId]) return false;
    delete this.data.users[userId];
    await this.persist();
    return true;
  }

  public async updateTokens(
    userId: string,
    accessToken: string,
    refreshToken: string,
    expiresAt: number,
  ): Promise<VerifiedUser | undefined> {
    const user = this.data.users[userId];
    if (!user) return undefined;
    user.accessToken = accessToken;
    user.refreshToken = refreshToken;
    user.expiresAt = expiresAt;
    this.data.users[userId] = structuredClone(user);
    await this.persist();
    return structuredClone(user);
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
