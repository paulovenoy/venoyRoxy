import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const top: BotCommand = {
  key: 'top',
  data: new SlashCommandBuilder()
    .setName('top')
    .setDescription('Exibe a classificação dos membros com mais XP no servidor')
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, context) {
    const { guild } = interaction;
    if (!guild) return;

    await interaction.deferReply();

    const leaderboard = context.levelStore.getLeaderboard(guild.id, 10);
    const guildSettings = context.store.get(guild.id);
    const defaultColor = guildSettings.defaultEmbedColor;

    if (leaderboard.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(defaultColor)
        .setTitle(`🏆 Ranking de XP — ${guild.name}`)
        .setDescription('Nenhum membro possui XP registrado neste servidor ainda. Comece a conversar para subir de nível!')
        .setTimestamp();
      await interaction.editReply({ embeds: [emptyEmbed] });
      return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    const lines = await Promise.all(
      leaderboard.map(async (entry, index) => {
        const medal = medals[index] ?? `**#${index + 1}**`;
        const user = await interaction.client.users.fetch(entry.userId).catch(() => null);
        const name = user ? user.username : `ID: ${entry.userId}`;
        return `${medal} **${name}** — Nível **${entry.level}** (${entry.xp.toLocaleString('pt-BR')} XP)`;
      }),
    );

    const embed = new EmbedBuilder()
      .setColor(defaultColor)
      .setTitle(`🏆 Ranking dos Mais Ativos — ${guild.name}`)
      .setDescription(lines.join('\n\n'))
      .setFooter({ text: 'Ganhe XP enviando mensagens no chat!' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
