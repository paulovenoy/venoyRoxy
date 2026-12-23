import {
  Client,
  GatewayIntentBits,
  Partials,
} from 'discord.js';
import type { ConfigStore } from '../config/store.js';
import type { ProductStore } from '../config/product-store.js';
import type { TicketStore } from '../config/ticket-store.js';
import type { KeyStore } from '../config/key-store.js';
import type { EconomyStore } from '../config/economy-store.js';
import type { GiftStore } from '../config/gift-store.js';
import type { LevelStore } from '../config/level-store.js';
import type { VerificationStore } from '../config/verification-store.js';
import { registerEvents } from './events.js';

export function createBotClient(
  store: ConfigStore,
  productStore: ProductStore,
  ticketStore: TicketStore,
  keyStore: KeyStore,
  economyStore: EconomyStore,
  giftStore: GiftStore,
  levelStore: LevelStore,
  verificationStore: VerificationStore,
): Client {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildVoiceStates,
    ],
    partials: [Partials.Channel, Partials.Message, Partials.GuildMember, Partials.Reaction],
    allowedMentions: {
      parse: ['users', 'roles'],
      repliedUser: false,
    },
  });

  registerEvents(client, store, productStore, ticketStore, keyStore, economyStore, giftStore, levelStore, verificationStore);
  return client;
}
