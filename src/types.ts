import type { ChatInputCommandInteraction, Client, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import type { ConfigStore } from './config/store.js';
import type { ProductStore } from './config/product-store.js';
import type { TicketStore } from './config/ticket-store.js';
import type { KeyStore } from './config/key-store.js';
import type { EconomyStore } from './config/economy-store.js';
import type { GiftStore } from './config/gift-store.js';
import type { LevelStore } from './config/level-store.js';
import type { XpRoleSettings } from './config/xp-ranks.js';

import type { VerificationStore } from './config/verification-store.js';

export const commandKeys = [
  'ping',
  'ajuda',
  'servidor',
  'usuario',
  'embed',
  'limpar',
  'cleardm',
  'ticket',
  'gerarkey',
  'resgatarkey',
  'falar',
  '8ball',
  'avatar',
  'sorteio',
  'dm',
  'config',
  'sugestao',
  'anunciar',
  'ban',
  'kick',
  'castigo',
  'descastigo',
  'trancar',
  'destrancar',
  'lentidao',
  'daily',
  'saldo',
  'pay',
  'trabalhar',
  'roubar',
  'rank',
  'top',
  'ship',
  'enquete',
  'coinflip',
  'gerargift',
  'resgatargift',
  'abracar',
  'beijar',
  'template',
  'roblox',
  'painel',
  'suporte',
  'status',
  'call',
  'niveis',
  'dado',
  'escolher',
  'duelo',
] as const;

export type CommandKey = (typeof commandKeys)[number];
export type HexColor = `#${string}`;

export interface VerifiedUser {
  userId: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  verifiedAt: string;
}

export interface LevelSettings {
  enabled: boolean;
  announceChannelId: string;
  levelUpMessage: string;
  imageUrl?: string;
  thumbnailUrl?: string;
}

export interface TicketDropdownOption {
  label: string;
  value: string;
  description: string;
  emoji?: string;
}

export interface TicketSettings {
  enabled: boolean;
  categoryId: string;
  supportRoleId: string;
  logsChannelId: string;
  feedbackChannelId: string;
  type: 'buttons' | 'dropdown';
  aiEnabled: boolean;
  defaultMessages: string[];
  scheduleEnabled: boolean;
  startHour: number;
  endHour: number;
  outOfHoursMessage: string;
  dropdownOptions: TicketDropdownOption[];
  imageUrl?: string;
  thumbnailUrl?: string;
  ratingImageUrl?: string;
  ratingThumbnailUrl?: string;
}

export interface GuildSettings {
  guildId: string;
  welcome: {
    enabled: boolean;
    channelId: string;
    message: string;
    imageUrl?: string;
    thumbnailUrl?: string;
  };
  logs: {
    enabled: boolean;
    channelId: string;
  };
  autoRoleId: string;
  defaultEmbedColor: HexColor;
  embedColorCustomized?: boolean;
  antiInvite: boolean;
  suggestionsChannelId: string;
  announcementChannelId: string;
  pixKey: string;
  levelSystem: LevelSettings;
  xpRoles: XpRoleSettings;
  ticket: TicketSettings;
  commands: Record<CommandKey, boolean>;
  updatedAt: string;
}

export interface CommandContext {
  client: Client;
  store: ConfigStore;
  productStore: ProductStore;
  ticketStore: TicketStore;
  keyStore: KeyStore;
  economyStore: EconomyStore;
  giftStore: GiftStore;
  levelStore: LevelStore;
  verificationStore: VerificationStore;
}

export interface BotCommand {
  key: CommandKey;
  inDirectMessages?: true;
  data: {
    readonly name: string;
    toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody;
  };
  execute(
    interaction: ChatInputCommandInteraction,
    context: CommandContext,
  ): Promise<void>;
}

export interface DiscordOAuthUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}

export interface DiscordOAuthGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

// ─── Economy (RoxyCoins) ───

export interface EconomyProfile {
  userId: string;
  guildId: string;
  balance: number;
  lastDaily: string;
  dailyStreak: number;
  lastWork: string;
  lastRob: string;
}

export interface GiftData {
  id: string;
  guildId: string;
  code: string;
  amount: number;
  maxUses: number;
  usedCount: number;
  usedBy: string[];
  createdAt: string;
}

// ─── Products & Store ───

export interface Product {
  id: string;
  guildId: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  content: string;
  imageUrl: string;
  active: boolean;
  createdAt: string;
}

export interface Coupon {
  id: string;
  guildId: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

export interface Order {
  id: string;
  guildId: string;
  productId: string;
  productName: string;
  buyerName: string;
  buyerContact: string;
  couponCode: string;
  originalPrice: number;
  finalPrice: number;
  status: 'pending' | 'approved' | 'delivered' | 'cancelled';
  content: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Keys ───

export interface KeyData {
  id: string;
  guildId: string;
  code: string;
  roleId: string;
  maxUses: number;
  usedCount: number;
  usedBy: string[];
  createdAt: string;
}

// ─── Tickets ───

export interface TicketData {
  id: string;
  guildId: string;
  channelId: string;
  voiceChannelId?: string;
  userId: string;
  username: string;
  reason: string;
  claimedBy: string;
  claimedByTag: string;
  status: 'open' | 'claimed' | 'closed';
  createdAt: string;
  closedAt: string;
  transcript: TicketMessage[];
}

export interface TicketMessage {
  authorId: string;
  authorTag: string;
  content: string;
  timestamp: string;
}

