import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { ChannelType, DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
import type { Client, VoiceChannel, VoiceState } from 'discord.js';
import { z } from 'zod';
import { logger } from '../lib/logger.js';

const roomSchema = z.object({
  guildId: z.string(),
  channelId: z.string(),
  ownerId: z.string(),
  isPrivate: z.boolean(),
});
export type VoiceRoom = z.infer<typeof roomSchema>;

export class VoiceRooms {
  private records = new Map<string, VoiceRoom>();
  private pending = new Map<string, string>();
  private timers = new Map<string, NodeJS.Timeout>();
  private loading?: Promise<void>;
  private writes: Promise<void> = Promise.resolve();
  private readonly file = resolve('data/voice-rooms.json');

  private load() {
    this.loading ??= readFile(this.file, 'utf8').then((raw) => {
      for (const room of z.array(roomSchema).parse(JSON.parse(raw))) this.records.set(room.channelId, room);
    }).catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
    return this.loading;
  }

  private save() {
    this.writes = this.writes.catch(() => undefined).then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      const temporary = this.file + '.tmp';
      await writeFile(temporary, JSON.stringify([...this.records.values()], null, 2), 'utf8');
      await rename(temporary, this.file);
    });
    return this.writes;
  }

  async owned(guildId: string, userId: string): Promise<VoiceRoom | undefined> {
    await this.load();
    return [...this.records.values()].find((r) => r.guildId === guildId && r.ownerId === userId);
  }

  async get(channelId: string): Promise<VoiceRoom | undefined> {
    await this.load();
    return this.records.get(channelId);
  }

  async create(guildId: string, userId: string, isPrivate: boolean, createChannel: () => Promise<VoiceChannel>) {
    await this.load();
    const key = guildId + ':' + userId;
    if (this.pending.has(key) || [...this.records.values()].some((room) => room.guildId === guildId && room.ownerId === userId)) {
      return { status: 'exists' as const };
    }
    const count = [...this.records.values()].filter((room) => room.guildId === guildId).length
      + [...this.pending.values()].filter((id) => id === guildId).length;
    if (count >= 10) return { status: 'limit' as const };

    this.pending.set(key, guildId);
    try {
      const channel = await createChannel();
      this.records.set(channel.id, { guildId, channelId: channel.id, ownerId: userId, isPrivate });
      try {
        await this.save();
      } catch (error) {
        this.records.delete(channel.id);
        await channel.delete('Falha ao registrar a sala temporária da Roxy').catch(() => undefined);
        throw error;
      }
      this.watch(channel);
      return { status: 'created' as const, channel };
    } finally {
      this.pending.delete(key);
    }
  }

  private cancel(id: string) {
    const timer = this.timers.get(id);
    if (timer) clearTimeout(timer);
    this.timers.delete(id);
  }

  private watch(channel: VoiceChannel) {
    if (channel.members.some((member) => !member.user.bot)) {
      this.cancel(channel.id);
      return;
    }
    if (this.timers.has(channel.id)) return;

    const timer = setTimeout(async () => {
      this.timers.delete(channel.id);
      try {
        const fresh = await channel.guild.channels.fetch(channel.id);
        if (fresh?.type === ChannelType.GuildVoice && !fresh.members.some((member) => !member.user.bot)) {
          await fresh.delete('Sala temporária da Roxy ficou vazia por 5 minutos');
        }
        if (!fresh) await this.forget(channel.id);
      } catch (error) {
        if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownChannel) {
          await this.forget(channel.id).catch((err) => logger.warn('Falha ao atualizar o registro de calls.', err));
        } else {
          logger.warn('Não foi possível limpar a sala temporária.', error);
        }
      }
    }, 5 * 60_000);
    this.timers.set(channel.id, timer);
    timer.unref();
  }

  async sync(client: Client) {
    await this.load();
    await Promise.all([...this.records.values()].map(async (room) => {
      const guild = client.guilds.cache.get(room.guildId);
      if (!guild) return;
      try {
        const channel = await guild.channels.fetch(room.channelId);
        if (channel?.type === ChannelType.GuildVoice) this.watch(channel);
        else await this.forget(room.channelId);
      } catch (error) {
        if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownChannel) await this.forget(room.channelId);
        else logger.warn('Não foi possível restaurar uma sala de voz temporária.', error);
      }
    }));
  }

  async voiceChanged(oldState: VoiceState, newState: VoiceState) {
    if (oldState.channelId === newState.channelId) return;
    await this.load();
    for (const channel of [oldState.channel, newState.channel]) {
      if (channel?.type === ChannelType.GuildVoice && this.records.has(channel.id)) this.watch(channel);
    }
  }

  async forget(channelId: string) {
    await this.load();
    this.cancel(channelId);
    if (this.records.delete(channelId)) await this.save();
  }
}

export const voiceRooms = new VoiceRooms();
