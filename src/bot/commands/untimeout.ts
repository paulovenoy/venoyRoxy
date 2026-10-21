import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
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
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (!member) {
      await interaction.editReply({ content: '❌ Membro não encontrado no servidor.' });
      return;
    }

    if (!member.isCommunicationDisabled()) {
      await interaction.editReply({ content: '⚠️ Este membro não está em castigo.' });
      return;
    }

    try {
      await member.timeout(null, `Castigo removido por ${interaction.user.tag}`);

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor('#57F287')
        .setTitle('🔊 Castigo Removido')
        .setDescription(`O castigo do membro **${targetUser.tag}** foi removido por ${interaction.user}.`)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao remover o castigo: ${error}` });
    }
  },
};
