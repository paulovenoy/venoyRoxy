import {
  SlashCommandBuilder,
  InteractionContextType,
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const falar: BotCommand = {
  key: 'falar',
  data: new SlashCommandBuilder()
    .setName('falar')
    .setDescription('Faz o bot enviar uma mensagem em um canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) =>
      option.setName('mensagem').setDescription('Conteúdo da mensagem').setMaxLength(2000).setRequired(true),
    )
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal onde a mensagem será enviada')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    ),
  async execute(interaction) {
    if (!interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const mensagem = interaction.options.getString('mensagem', true);
    const channelOption = interaction.options.getChannel('canal');

    const canal = channelOption
      ? await interaction.guild.channels.fetch(channelOption.id).catch(() => null)
      : (interaction.channel as TextChannel | null);

    if (!canal || !canal.isTextBased() || !('send' in canal)) {
      await interaction.editReply({ content: '❌ Canal inválido.' });
      return;
    }

    const sent = await (canal as TextChannel).send({ content: mensagem });
    await interaction.editReply({ content: `✅ [Abrir mensagem publicada](${sent.url}) em ${canal}.` });
  },
};
