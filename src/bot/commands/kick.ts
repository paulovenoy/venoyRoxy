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

export const kick: BotCommand = {
  key: 'kick',
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsar um membro do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Membro a ser expulso').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('motivo').setDescription('Motivo da expulsão').setMaxLength(400),
    ),
  async execute(interaction) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('motivo') ?? 'Sem motivo informado';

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

    if (!member.kickable) {
      await interaction.editReply({ content: '❌ Não consigo expulsar este usuário. O cargo dele pode ser superior ao do bot.' });
      return;
    }

    await member.kick(`${reason} | Expulso por ${interaction.user.tag}`);

    const embed = new EmbedBuilder()
      .setColor(roxyEmbedColor)
      .setTitle('👢 Membro Expulso')
      .setDescription(
        `**Usuário:** ${targetUser.tag} (\`${targetUser.id}\`)\n` +
          `**Autor:** ${interaction.user}\n` +
          `**Motivo:** ${reason}`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
