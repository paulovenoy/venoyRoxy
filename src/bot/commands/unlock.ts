import { roxyEmbedColor } from '../../lib/brand.js';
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

export const destrancar: BotCommand = {
  key: 'destrancar',
  data: new SlashCommandBuilder()
    .setName('destrancar')
    .setDescription('Destranca um canal permitindo envio de mensagens pelos membros')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal a ser destrancado')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channelOption = interaction.options.getChannel('canal');
    const canal = channelOption
      ? await interaction.guild.channels.fetch(channelOption.id).catch(() => null)
      : (interaction.channel as TextChannel | null);

    if (!canal || !canal.isTextBased() || !('permissionOverwrites' in canal)) {
      await interaction.editReply({ content: '❌ Canal de texto inválido.' });
      return;
    }

    try {
      await (canal as TextChannel).permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: null },
        { reason: `Destrancado por ${interaction.user.tag}` },
      );

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🔓 Canal Destrancado')
        .setDescription(`O canal ${canal} foi destrancado por ${interaction.user}.`)
        .setTimestamp();

      await (canal as TextChannel).send({ embeds: [embed] }).catch(() => undefined);
      await interaction.editReply({ content: `✅ Canal ${canal} destrancado com sucesso.` });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao destrancar o canal: ${error}` });
    }
  },
};
