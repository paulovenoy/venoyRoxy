import { resolve } from 'node:path';
import { Events } from 'discord.js';
import { commandRegistration } from './bot/commands/index.js';
import { createBotClient } from './bot/client.js';
import { ConfigStore } from './config/store.js';
import { ProductStore } from './config/product-store.js';
import { TicketStore } from './config/ticket-store.js';
import { KeyStore } from './config/key-store.js';
import { EconomyStore } from './config/economy-store.js';
import { GiftStore } from './config/gift-store.js';
import { LevelStore } from './config/level-store.js';
import { VerificationStore } from './config/verification-store.js';
import { createDashboardServer } from './dashboard/server.js';
import { env } from './env.js';
import { logger } from './lib/logger.js';

const store = new ConfigStore(resolve('data/guild-config.json'));
const productStore = new ProductStore(resolve('data/products.json'));
const ticketStore = new TicketStore(resolve('data/tickets.json'));
const keyStore = new KeyStore(resolve('data/keys.json'));
const economyStore = new EconomyStore(resolve('data/economy.json'));
const giftStore = new GiftStore(resolve('data/gifts.json'));
const levelStore = new LevelStore(resolve('data/levels.json'));
const verificationStore = new VerificationStore(resolve('data/verified-users.json'));

await Promise.all([
  store.init(),
  productStore.init(),
  ticketStore.init(),
  keyStore.init(),
  economyStore.init(),
  giftStore.init(),
  levelStore.init(),
  verificationStore.init(),
]);

const client = createBotClient(store, productStore, ticketStore, keyStore, economyStore, giftStore, levelStore, verificationStore);
if (env.REGISTER_COMMANDS_ON_START) {
  client.once(Events.ClientReady, async (readyClient) => {
    try {
      const body = commandRegistration(false);
      await readyClient.application.commands.set(body);
      logger.info(body.length + ' comandos globais registrados.');
    } catch (error) {
      logger.error('Não foi possível registrar os comandos globais.', error);
    }
  });
}
await client.login(env.DISCORD_TOKEN);

const app = createDashboardServer(client, store, productStore, ticketStore, keyStore, economyStore, levelStore, verificationStore);
const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info(`Dashboard disponível em http://localhost:${env.PORT}.`);
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Encerrando aplicação após ${signal}.`);
  server.close(() => logger.info('Servidor HTTP encerrado.'));
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => logger.error('Promise rejeitada sem tratamento.', error));
process.on('uncaughtException', (error) => {
  logger.error('Exceção não tratada.', error);
  process.exit(1);
});
