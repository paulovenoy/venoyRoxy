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

export const trancar: BotCommand = {
  key: 'trancar',
  data: new SlashCommandBuilder()
    .setName('trancar')
    .setDescription('Tranca um canal impedindo envio de mensagens pelos membros')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal a ser trancado')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    )
    .addStringOption((option) =>
      option.setName('motivo').setDescription('Motivo do trancamento').setMaxLength(500),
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

    const reason = interaction.options.getString('motivo') ?? 'Sem motivo informado';

    try {
      await (canal as TextChannel).permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: false },
        { reason: `${reason} | Trancado por ${interaction.user.tag}` },
      );

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🔒 Canal Trancado')
        .setDescription(`O canal ${canal} foi trancado por ${interaction.user}.\n**Motivo:** ${reason}`)
        .setTimestamp();

      await (canal as TextChannel).send({ embeds: [embed] }).catch(() => undefined);
      await interaction.editReply({ content: `✅ Canal ${canal} trancado com sucesso.` });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao trancar o canal: ${error}` });
    }
  },
};
