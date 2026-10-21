import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const kick: BotCommand = {
  key: 'kick',
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsar um membro do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Membro a ser expulsom').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('motivo').setDescription('Motivo da expulsão').setMaxLength(500),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('motivo') ?? 'Sem motivo informado';

    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (!member) {
      await interaction.editReply({ content: '❌ Membro não encontrado no servidor.' });
      return;
    }

    if (!member.kickable) {
      await interaction.editReply({ content: '❌ Não consigo expulsar este usuário. O cargo dele pode ser superior ao do bot.' });
      return;
    }

    try {
      await member.kick(`${reason} | Expulso por ${interaction.user.tag}`);

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor('#FEE75C')
        .setTitle('👢 Membro Expulso')
        .setDescription(
          `**Usuário:** ${targetUser.tag} (\`${targetUser.id}\`)\n` +
            `**Autor:** ${interaction.user}\n` +
            `**Motivo:** ${reason}`,
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao expulsar o usuário: ${error}` });
    }
  },
};
