import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const ban: BotCommand = {
  key: 'ban',
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banir um membro do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Membro a ser banido').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('motivo').setDescription('Motivo do banimento').setMaxLength(500),
    )
    .addIntegerOption((option) =>
      option
        .setName('deletar_dias')
        .setDescription('Dias de mensagens a serem apagadas (0 a 7)')
        .setMinValue(0)
        .setMaxValue(7),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('motivo') ?? 'Sem motivo informado';
    const deleteDays = interaction.options.getInteger('deletar_dias') ?? 0;

    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (member) {
      if (!member.bannable) {
        await interaction.editReply({ content: '❌ Não consigo banir este usuário. O cargo dele pode ser superior ao do bot.' });
        return;
      }
    }

    try {
      await interaction.guild.members.ban(targetUser.id, {
        reason: `${reason} | Banido por ${interaction.user.tag}`,
        deleteMessageSeconds: deleteDays * 24 * 60 * 60,
      });

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor('#ED4245')
        .setTitle('🔨 Membro Banido')
        .setDescription(
          `**Usuário:** ${targetUser.tag} (\`${targetUser.id}\`)\n` +
            `**Autor:** ${interaction.user}\n` +
            `**Motivo:** ${reason}`,
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao banir o usuário: ${error}` });
    }
  },
};
