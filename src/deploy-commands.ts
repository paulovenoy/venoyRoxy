import { REST, Routes } from 'discord.js';
import { commandRegistration } from './bot/commands/index.js';
import { env } from './env.js';
import { logger } from './lib/logger.js';

if (!env.DISCORD_CLIENT_ID) {
  logger.error('Defina DISCORD_CLIENT_ID para registrar os comandos manualmente.');
  process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);
const guildId = process.argv.includes('--global') ? undefined : env.DEV_GUILD_ID;
const body = commandRegistration(Boolean(guildId));
const route = guildId
  ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, guildId)
  : Routes.applicationCommands(env.DISCORD_CLIENT_ID);

try {
  await rest.put(route, { body });
  logger.info(`${body.length} comandos registrados ${guildId ? 'no servidor de testes' : 'globalmente'}.`);
} catch (error) {
  logger.error('Falha ao registrar os comandos.', error);
  process.exitCode = 1;
}
