import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const lentidao: BotCommand = {
  key: 'lentidao',
  data: new SlashCommandBuilder()
    .setName('lentidao')
    .setDescription('Altera a lentidão (modo lento) de um canal em segundos')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((option) =>
      option
        .setName('segundos')
        .setDescription('Tempo em segundos (0 para desativar, máx 21600 = 6h)')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true),
    )
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal a ser alterado')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const seconds = interaction.options.getInteger('segundos', true);
    const channelOption = interaction.options.getChannel('canal');

    const canal = channelOption
      ? await interaction.guild.channels.fetch(channelOption.id).catch(() => null)
      : (interaction.channel as TextChannel | null);

    if (!canal || !canal.isTextBased() || !('setRateLimitPerUser' in canal)) {
      await interaction.editReply({ content: '❌ Canal de texto inválido.' });
      return;
    }

    try {
      await (canal as TextChannel).setRateLimitPerUser(
        seconds,
        `Lentidão alterada por ${interaction.user.tag}`,
      );

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor(settings.defaultEmbedColor)
        .setTitle('⏱️ Modo Lento Alterado')
        .setDescription(
          seconds > 0
            ? `O modo lento de ${canal} foi definido para **${seconds} segundos**.`
            : `O modo lento de ${canal} foi **desativado**.`,
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao alterar modo lento: ${error}` });
    }
  },
};
