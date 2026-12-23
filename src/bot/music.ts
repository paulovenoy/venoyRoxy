import { execFile, spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import {
  AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus, createAudioPlayer,
  createAudioResource, entersState, getVoiceConnection, joinVoiceChannel,
} from '@discordjs/voice';
import type { AudioPlayer, VoiceConnection } from '@discordjs/voice';
import type { Attachment, VoiceChannel, VoiceState } from 'discord.js';
import { ChannelType } from 'discord.js';
import { logger } from '../lib/logger.js';

const types = {
  mp3: 'mp3', wav: 'wav', m4a: 'mov', mp4: 'mov', aac: 'aac',
  ogg: 'ogg', opus: 'ogg', webm: 'matroska', flac: 'flac',
} as const;
const maxBytes = 20 * 1024 * 1024;
const maxTrackMs = 15 * 60_000;
const demoPath = fileURLToPath(new URL('../../public/roxy-demo.ogg', import.meta.url));

export type Track = { name: string; requesterId: string; source: 'demo' }
  | { name: string; requesterId: string; source: 'upload'; url: string; format: (typeof types)[keyof typeof types] };

export function demoTrack(requesterId: string): Track {
  return { name: 'Vinheta Roxy · Venoy Studio', requesterId, source: 'demo' };
}

export function verifyAudioFormats() {
  execFile('ffmpeg', ['-version'], { timeout: 5000, windowsHide: true }, (error) => {
    if (error) logger.warn('FFmpeg indisponível. O player ainda aceita arquivos OGG/WebM Opus e a faixa demo.');
    else logger.info('FFmpeg disponível para reprodução de áudio na call.');
  });
}

export function attachmentTrack(attachment: Attachment, requesterId: string): Track | undefined {
  const extension = attachment.name.split('.').at(-1)?.toLowerCase() ?? '';
  if (!Object.hasOwn(types, extension) || attachment.size <= 0 || attachment.size > maxBytes) return;
  try {
    const url = new URL(attachment.url);
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname) ||
        !/^\/attachments\/\d+\/\d+\//.test(url.pathname)) return;
    return { source: 'upload', name: attachment.name, requesterId, url: url.href, format: types[extension as keyof typeof types] };
  } catch {
    return undefined;
  }
}

async function fetchAudio(track: Extract<Track, { source: 'upload' }>, controller: AbortController) {
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch(track.url, { signal: controller.signal, redirect: 'error' });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('O arquivo do Discord não está disponível ou excede 20 MB.');
  }
  let bytes = 0;
  const source = Readable.from(response.body.values());
  const limited = new Transform({
    transform(chunk: Buffer, _encoding, next) {
      bytes += chunk.length;
      if (bytes > maxBytes) next(new Error('O áudio excede o limite de 20 MB.'));
      else next(null, chunk);
    },
  });
  void pipeline(source, limited).catch(() => undefined);
  return limited;
}

export async function trackResource(track: Track, controller: AbortController) {
  if (track.source === 'demo') {
    const input = createReadStream(demoPath, { signal: controller.signal });
    return createAudioResource(input, { inputType: StreamType.OggOpus });
  }
  const input = await fetchAudio(track, controller);
  if (controller.signal.aborted) {
    input.destroy();
    throw new Error('Reprodução cancelada.');
  }
  const ffmpeg = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-protocol_whitelist', 'pipe',
    '-f', track.format, '-i', 'pipe:0', '-map', '0:a:0', '-vn', '-t', '900',
    '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '2', '-f', 'ogg', 'pipe:1',
  ], { signal: controller.signal, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const spawned = await new Promise<boolean>((resolve, reject) => {
    ffmpeg.once('spawn', () => resolve(true));
    ffmpeg.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') resolve(false);
      else reject(error);
    });
  });
  if (!spawned) {
    if (track.format === 'ogg' || track.format === 'matroska') {
      return createAudioResource(input, { inputType: track.format === 'ogg' ? StreamType.OggOpus : StreamType.WebmOpus });
    }
    input.destroy();
    throw new Error('O servidor precisa do FFmpeg para este formato. Use OGG Opus ou a faixa demo.');
  }
  ffmpeg.once('close', (code) => {
    if (code !== 0 && !controller.signal.aborted) {
      ffmpeg.stdout.destroy(new Error('Não consegui decodificar este arquivo de áudio.'));
    }
  });
  controller.signal.addEventListener('abort', () => input.destroy(), { once: true });
  void pipeline(input, ffmpeg.stdin).catch(() => undefined);
  return createAudioResource(ffmpeg.stdout, { inputType: StreamType.OggOpus });
}

type Session = {
  channel: VoiceChannel;
  hostId: string;
  previousChannelId?: string;
  connection: VoiceConnection;
  player: AudioPlayer;
  queue: Track[];
  current?: Track;
  controller?: AbortController;
  deadline?: NodeJS.Timeout;
  idle?: NodeJS.Timeout;
  lastError?: string;
};

class Music {
  private sessions = new Map<string, Session>();

  get(guildId: string) {
    return this.sessions.get(guildId);
  }

  add(channel: VoiceChannel, track: Track) {
    let session = this.sessions.get(channel.guild.id);
    if (session && session.channel.id !== channel.id) return { status: 'other' as const };
    if (session && session.queue.length >= 10) return { status: 'full' as const };
    if (!session && this.sessions.size >= 3) return { status: 'limit' as const };

    if (!session) {
      const oldChannel = getVoiceConnection(channel.guild.id)?.joinConfig.channelId;
      const connection = joinVoiceChannel({
        channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator,
        selfDeaf: true, selfMute: false,
      });
      const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
      const created: Session = {
        channel, hostId: track.requesterId, player, connection, queue: [],
        ...(oldChannel && oldChannel !== channel.id ? { previousChannelId: oldChannel } : {}),
      };
      this.sessions.set(channel.guild.id, created);
      connection.subscribe(player);
      connection.on(VoiceConnectionStatus.Destroyed, () => this.stop(created, false));
      connection.on(VoiceConnectionStatus.Disconnected, () => {
        void entersState(connection, VoiceConnectionStatus.Ready, 8000).catch(() => this.stop(created, false));
      });
      player.on('error', (error) => {
        created.lastError = 'Não consegui reproduzir o arquivo. Confira o formato ou experimente a faixa demo.';
        logger.warn('A faixa da Roxy falhou durante a reprodução.', error.message);
      });
      player.on(AudioPlayerStatus.Idle, () => this.advance(created));
      session = created;
    }

    session.queue.push(track);
    if (!session.current) this.advance(session);
    return { status: 'added' as const, session };
  }

  private cancelTrack(session: Session) {
    session.controller?.abort();
    delete session.controller;
    if (session.deadline) clearTimeout(session.deadline);
    delete session.deadline;
    delete session.current;
  }

  private advance(session: Session) {
    if (this.get(session.channel.guild.id) !== session) return;
    this.cancelTrack(session);
    if (session.idle) clearTimeout(session.idle);
    delete session.idle;
    const track = session.queue.shift();
    if (!track) {
      const idle = setTimeout(() => this.stop(session), 90_000);
      session.idle = idle;
      idle.unref();
      return;
    }

    delete session.lastError;
    session.current = track;
    const controller = new AbortController();
    session.controller = controller;
    const deadline = setTimeout(() => {
      if (session.controller !== controller) return;
      if (!session.player.stop(true)) this.advance(session);
    }, maxTrackMs);
    deadline.unref();
    session.deadline = deadline;

    void (async () => {
      try {
        await entersState(session.connection, VoiceConnectionStatus.Ready, 15_000);
        if (controller.signal.aborted) return;
        const resource = await trackResource(track, controller);
        if (!controller.signal.aborted) session.player.play(resource);
        else resource.playStream.destroy();
      } catch (error) {
        if (controller.signal.aborted) return;
        session.lastError = error instanceof Error ? error.message : 'Não consegui iniciar o áudio.';
        logger.warn('Não foi possível iniciar a faixa da Roxy.', session.lastError);
        this.advance(session);
      }
    })();
  }

  skip(session: Session) {
    if (!session.player.stop(true)) this.advance(session);
  }

  stop(session: Session, restoreVoice = true) {
    if (this.get(session.channel.guild.id) !== session) return;
    this.sessions.delete(session.channel.guild.id);
    this.cancelTrack(session);
    if (session.idle) clearTimeout(session.idle);
    session.player.stop(true);
    if (session.connection.state.status !== VoiceConnectionStatus.Destroyed) session.connection.destroy();
    const previous = restoreVoice && session.previousChannelId
      ? session.channel.guild.channels.cache.get(session.previousChannelId) : undefined;
    if (previous?.type === ChannelType.GuildVoice) {
      joinVoiceChannel({
        channelId: previous.id, guildId: previous.guild.id, adapterCreator: previous.guild.voiceAdapterCreator,
        selfDeaf: true, selfMute: false,
      });
    }
  }

  voiceChanged(oldState: VoiceState, newState: VoiceState) {
    if (oldState.channelId === newState.channelId) return;
    const session = this.get(oldState.guild.id);
    if (session && oldState.channelId === session.channel.id && !session.channel.members.some((member) => !member.user.bot)) {
      this.stop(session);
    }
  }
}

export const music = new Music();
