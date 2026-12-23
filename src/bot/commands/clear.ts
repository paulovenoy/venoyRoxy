import {
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const clearCommand: BotCommand = {
  key: 'limpar',
  data: new SlashCommandBuilder()
    .setName('limpar')
    .setDescription('Apaga mensagens recentes do canal.')
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((option) =>
      option
        .setName('quantidade')
        .setDescription('Quantidade de mensagens entre 1 e 100.')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true),
    ),
  async execute(interaction) {
    const amount = interaction.options.getInteger('quantidade', true);
    const channel = interaction.channel;

    if (!channel || !channel.isTextBased() || !('bulkDelete' in channel)) {
      await interaction.reply({
        content: 'Este canal não permite apagar mensagens em massa.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const deleted = await channel.bulkDelete(amount, true);
    await interaction.editReply(deleted.size === amount
      ? `🧹 Apaguei **${deleted.size}** mensagens recentes.`
      : `🧹 Apaguei **${deleted.size}** de **${amount}** mensagens solicitadas. O Discord só permite apagar em massa mensagens dos últimos 14 dias.`);
  },
};
