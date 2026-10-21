import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { TicketData, TicketMessage } from '../types.js';

interface TicketDatabase {
  tickets: Record<string, TicketData>;
  counters?: Record<string, number>;
}

export class TicketStore {
  private data: TicketDatabase = { tickets: {}, counters: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<TicketDatabase>;
      this.data = {
        tickets: parsed.tickets ?? {},
        counters: parsed.counters ?? {},
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  public async getNextTicketNumber(guildId: string): Promise<number> {
    if (!this.data.counters) this.data.counters = {};
    const current = this.data.counters[guildId] ?? 0;
    const next = current + 1;
    this.data.counters[guildId] = next;
    await this.persist();
    return next;
  }

  public async createTicket(
    guildId: string,
    channelId: string,
    userId: string,
    username: string,
    reason: string,
  ): Promise<TicketData> {
    const id = randomBytes(8).toString('hex');
    const ticket: TicketData = {
      id,
      guildId,
      channelId,
      userId,
      username,
      reason,
      claimedBy: '',
      claimedByTag: '',
      status: 'open',
      createdAt: new Date().toISOString(),
      closedAt: '',
      transcript: [],
    };
    this.data.tickets[id] = structuredClone(ticket);
    await this.persist();
    return structuredClone(ticket);
  }

  public findByChannel(channelId: string): TicketData | undefined {
    const ticket = Object.values(this.data.tickets).find(
      (t) => t.channelId === channelId && t.status !== 'closed',
    );
    return ticket ? structuredClone(ticket) : undefined;
  }

  public findOpenByUser(guildId: string, userId: string): TicketData | undefined {
    const ticket = Object.values(this.data.tickets).find(
      (t) => t.guildId === guildId && t.userId === userId && t.status !== 'closed',
    );
    return ticket ? structuredClone(ticket) : undefined;
  }

  public listByGuild(guildId: string): TicketData[] {
    return Object.values(this.data.tickets)
      .filter((t) => t.guildId === guildId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async claimTicket(
    ticketId: string,
    staffId: string,
    staffTag: string,
  ): Promise<TicketData | undefined> {
    const ticket = this.data.tickets[ticketId];
    if (!ticket || ticket.status === 'closed') return undefined;
    ticket.claimedBy = staffId;
    ticket.claimedByTag = staffTag;
    ticket.status = 'claimed';
    this.data.tickets[ticketId] = structuredClone(ticket);
    await this.persist();
    return structuredClone(ticket);
  }

  public async setVoiceChannel(
    ticketId: string,
    voiceChannelId: string,
  ): Promise<TicketData | undefined> {
    const ticket = this.data.tickets[ticketId];
    if (!ticket) return undefined;
    ticket.voiceChannelId = voiceChannelId;
    this.data.tickets[ticketId] = structuredClone(ticket);
    await this.persist();
    return structuredClone(ticket);
  }

  public async closeTicket(
    ticketId: string,
    transcript: TicketMessage[],
  ): Promise<TicketData | undefined> {
    const ticket = this.data.tickets[ticketId];
    if (!ticket) return undefined;
    ticket.status = 'closed';
    ticket.closedAt = new Date().toISOString();
    ticket.transcript = transcript;
    this.data.tickets[ticketId] = structuredClone(ticket);
    await this.persist();
    return structuredClone(ticket);
  }

  public getTicket(ticketId: string): TicketData | undefined {
    return this.data.tickets[ticketId]
      ? structuredClone(this.data.tickets[ticketId])
      : undefined;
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
