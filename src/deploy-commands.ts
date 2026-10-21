import { REST, Routes } from 'discord.js';
import { commands } from './bot/commands/index.js';
import { env } from './env.js';
import { logger } from './lib/logger.js';

const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);
const body = commands.map((command) => command.data.toJSON());

try {
  logger.info('Atualizando comandos na API do Discord...');

  // If a test guild is set, clear guild-specific commands first so there are no duplicates
  if (env.DEV_GUILD_ID) {
    await rest.put(
      Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID),
      { body: [] },
    );
  }

  // Register clean list of Global Commands
  await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body });
  logger.info(`✅ ${commands.length} comandos globais registrados com sucesso na API do Discord!`);
} catch (error) {
  logger.error('Falha ao registrar os comandos.', error);
  process.exitCode = 1;
}
