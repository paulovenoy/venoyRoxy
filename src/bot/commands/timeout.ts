import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const castigo: BotCommand = {
  key: 'castigo',
  data: new SlashCommandBuilder()
    .setName('castigo')
    .setDescription('Coloca um membro em castigo (silencia temporariamente)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Membro a ser silenciado').setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('minutos')
        .setDescription('Duração do castigo em minutos')
        .setMinValue(1)
        .setMaxValue(40320) // Max 28 days
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('motivo').setDescription('Motivo do castigo').setMaxLength(500),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const minutes = interaction.options.getInteger('minutos', true);
    const reason = interaction.options.getString('motivo') ?? 'Sem motivo informado';

    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (!member) {
      await interaction.editReply({ content: '❌ Membro não encontrado no servidor.' });
      return;
    }

    if (!member.moderatable) {
      await interaction.editReply({ content: '❌ Não consigo aplicar castigo neste usuário. O cargo dele pode ser superior ao do bot.' });
      return;
    }

    try {
      const durationMs = minutes * 60 * 1000;
      await member.timeout(durationMs, `${reason} | Aplicado por ${interaction.user.tag}`);

      const settings = context.store.get(interaction.guildId);

      const embed = new EmbedBuilder()
        .setColor('#F5A623')
        .setTitle('🔇 Membro em Castigo')
        .setDescription(
          `**Usuário:** ${targetUser.tag} (\`${targetUser.id}\`)\n` +
            `**Duração:** ${minutes} minuto(s)\n` +
            `**Autor:** ${interaction.user}\n` +
            `**Motivo:** ${reason}`,
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `❌ Falha ao aplicar castigo: ${error}` });
    }
  },
};
