import { roxyEmbedColor } from '../../lib/brand.js';
import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import { fetchModerationTarget, moderationTargetError } from '../moderation.js';
import type { BotCommand } from '../../types.js';

export const descastigo: BotCommand = {
  key: 'descastigo',
  data: new SlashCommandBuilder()
    .setName('descastigo')
    .setDescription('Remove o castigo de um membro do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Membro a ter o castigo removido').setRequired(true),
    ),
  async execute(interaction) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const member = await fetchModerationTarget(interaction.guild, targetUser.id);
    const targetError = await moderationTargetError(interaction.guild, interaction.user.id, targetUser.id, member);
    if (targetError) {
      await interaction.editReply({ content: targetError });
      return;
    }

    if (!member) {
      await interaction.editReply({ content: '❌ Membro não encontrado no servidor.' });
      return;
    }

    if (!member.moderatable) {
      await interaction.editReply({ content: 'A Roxy não tem permissão para remover o castigo desse membro.' });
      return;
    }

    if (!member.isCommunicationDisabled()) {
      await interaction.editReply({ content: '⚠️ Este membro não está em castigo.' });
      return;
    }

    await member.timeout(null, `Castigo removido por ${interaction.user.tag}`);

    const embed = new EmbedBuilder()
      .setColor(roxyEmbedColor)
      .setTitle('🔊 Castigo Removido')
      .setDescription(`O castigo do membro **${targetUser.tag}** foi removido por ${interaction.user}.`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
