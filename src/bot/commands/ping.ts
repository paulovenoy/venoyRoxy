import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const pingCommand: BotCommand = {
  key: 'ping',
  inDirectMessages: true,
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Mostra a latência atual do bot.'),
  async execute(interaction) {
    await interaction.reply({
      content: 'Calculando latência...',
      ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}),
    });

    const latency = Date.now() - interaction.createdTimestamp;
    await interaction.editReply(
      `🏓 Pong! API: **${Math.round(interaction.client.ws.ping)} ms** • Resposta: **${latency} ms**`,
    );
  },
};
