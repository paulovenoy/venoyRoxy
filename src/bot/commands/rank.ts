import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';
import { xpForNextLevel } from '../../config/level-store.js';

function drawProgressBar(current: number, target: number, size = 10): string {
  if (target <= 0) target = 1;
  const percentage = Math.min(Math.max(current / target, 0), 1);
  const filled = Math.round(size * percentage);
  const empty = size - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  return `[\`${bar}\`] **${Math.floor(percentage * 100)}%**`;
}

export const rank: BotCommand = {
  key: 'rank',
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Exibe o nível, XP e classificação de um usuário no servidor')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option
        .setName('usuario')
        .setDescription('Usuário para consultar o rank (deixe em branco para ver o seu)')
        .setRequired(false),
    ),

  async execute(interaction, context) {
    const { guild, user } = interaction;
    if (!guild) return;

    await interaction.deferReply();

    const targetUser = interaction.options.getUser('usuario') ?? user;
    const levelData = context.levelStore.get(guild.id, targetUser.id);
    const userRank = context.levelStore.getUserRank(guild.id, targetUser.id);

    const guildSettings = context.store.get(guild.id);
    const defaultColor = guildSettings.defaultEmbedColor;

    const currentXp = levelData.xp;
    const currentLevel = levelData.level;

    const prevLevelXp = currentLevel > 0 ? xpForNextLevel(currentLevel) : 0;
    const nextLevelXp = xpForNextLevel(currentLevel + 1);

    const xpInLevel = currentXp - prevLevelXp;
    const xpNeededForLevel = nextLevelXp - prevLevelXp;

    const progressBar = drawProgressBar(xpInLevel, xpNeededForLevel);

    const embed = new EmbedBuilder()
      .setColor(defaultColor)
      .setAuthor({
        name: `Cartão de Nível — ${targetUser.tag}`,
        iconURL: targetUser.displayAvatarURL(),
      })
      .setThumbnail(targetUser.displayAvatarURL())
      .addFields(
        { name: '🥇 Rank no Servidor', value: `#**${userRank}**`, inline: true },
        { name: '⭐ Nível', value: `**${currentLevel}**`, inline: true },
        { name: '✨ XP Total', value: `**${currentXp.toLocaleString('pt-BR')}** XP`, inline: true },
        {
          name: '📊 Progresso para o Próximo Nível',
          value: `${progressBar}\n*${xpInLevel.toLocaleString('pt-BR')} / ${xpNeededForLevel.toLocaleString('pt-BR')} XP para o Nível ${currentLevel + 1}*`,
        },
        { name: '💬 Total de Mensagens', value: `**${levelData.totalMessages.toLocaleString('pt-BR')}** enviadas`, inline: true },
      )
      .setTimestamp();

    const icon = guild.iconURL();
    if (icon) embed.setFooter({ text: guild.name, iconURL: icon });
    else embed.setFooter({ text: guild.name });

    await interaction.editReply({ embeds: [embed] });
  },
};
