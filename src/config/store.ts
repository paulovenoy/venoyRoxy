import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createDefaultSettings } from './defaults.js';
import type { GuildSettings } from '../types.js';
import { roxyEmbedColor } from '../lib/brand.js';

interface ConfigDatabase {
  guilds: Record<string, GuildSettings>;
}

export class ConfigStore {
  private data: ConfigDatabase = { guilds: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });

    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ConfigDatabase>;
      this.data = { guilds: parsed.guilds ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  public get(guildId: string): GuildSettings {
    const defaults = createDefaultSettings(guildId);
    const existing = this.data.guilds[guildId];

    if (!existing) {
      this.data.guilds[guildId] = defaults;
      void this.persist().catch((error) => {
        console.error('Falha ao salvar a configuração inicial do servidor.', error);
      });
      return structuredClone(defaults);
    }

    const merged: GuildSettings = {
      ...defaults,
      ...existing,
      defaultEmbedColor: existing.embedColorCustomized ? existing.defaultEmbedColor ?? roxyEmbedColor : roxyEmbedColor,
      commands: {
        ...defaults.commands,
        ...Object.fromEntries(Object.keys(defaults.commands).filter((key) => key in (existing.commands ?? {}))
          .map((key) => [key, existing.commands[key as keyof GuildSettings['commands']]])),
      },
      welcome: {
        ...defaults.welcome,
        ...(existing.welcome ?? {}),
      },
      logs: {
        ...defaults.logs,
        ...(existing.logs ?? {}),
      },
      ticket: {
        ...defaults.ticket,
        ...(existing.ticket ?? {}),
      },
    };

    return structuredClone(merged);
  }

  public async update(
    guildId: string,
    updater: (current: GuildSettings) => GuildSettings,
  ): Promise<GuildSettings> {
    const current = this.get(guildId);
    const next = updater(current);
    next.guildId = guildId;
    next.updatedAt = new Date().toISOString();
    this.data.guilds[guildId] = structuredClone(next);
    await this.persist();
    return structuredClone(next);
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
