import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { xpForNextLevel } from '../../config/level-store.js';
import { xpRankAt } from '../../config/xp-ranks.js';
import { cardMessage, cardText, numberPt, roxyCard } from '../cards.js';

export const rank: BotCommand = {
  key: 'rank',
  data: new SlashCommandBuilder().setName('rank').setDescription('Mostra o nível, o progresso de XP e a posição de um membro.')
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro a consultar. Padrão: você.')),

  async execute(interaction, context) {
    const { guild } = interaction;
    if (!guild) return;
    const target = interaction.options.getUser('usuario') ?? interaction.user;
    const member = guild.members.cache.get(target.id);
    const settings = context.store.get(guild.id);
    const { level, xp, totalMessages } = context.levelStore.get(guild.id, target.id);
    const rank = context.levelStore.getUserRank(guild.id, target.id);
    const xpRole = settings.xpRoles.enabled ? xpRankAt(settings.xpRoles.ranks, level) : undefined;
    const nextRole = xpRole ? settings.xpRoles.ranks.find((entry) => entry.minLevel > level) : undefined;
    const levelStart = xpForNextLevel(level);
    const levelFinish = xpForNextLevel(level + 1);
    const earned = Math.max(0, xp - levelStart);
    const needed = levelFinish - levelStart;
    const percent = Math.min(100, Math.floor(earned * 100 / needed));
    const filled = Math.floor(percent / 5);
    const bar = '━'.repeat(filled) + '┄'.repeat(20 - filled);

    const card = roxyCard(settings.defaultEmbedColor, cardText(member?.displayName ?? target.displayName),
      `**Nível ${numberPt.format(level)}** · ${rank ? `Posição **#${numberPt.format(rank)}** no servidor` : 'Ainda sem posição no ranking'}`,
      member?.displayAvatarURL({ size: 256 }) ?? target.displayAvatarURL({ size: 256 }));

    card.addTextDisplayComponents(
      (text) => text.setContent([
        `**Nível ${level + 1}** · ${percent}%`,
        `\`${bar}\``,
        `${numberPt.format(earned)} de ${numberPt.format(needed)} XP nesta etapa · faltam **${numberPt.format(Math.max(0, levelFinish - xp))} XP**`,
      ].join('\n')),
      (text) => text.setContent(`**${numberPt.format(xp)} XP** acumulados · **${numberPt.format(totalMessages)}** mensagens com XP`),
    );

    if (xpRole) {
      card.addTextDisplayComponents((text) => text.setContent(`**Faixa de XP** ${cardText(xpRole.name)}`
        + (nextRole ? ` · **Próxima faixa** ${cardText(nextRole.name)} no nível ${nextRole.minLevel}` : ' · Faixa máxima alcançada')));
    }

    if (settings.commands.top) {
      card.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`roxy:xp:${interaction.user.id}:open:1`)
          .setLabel('Ver ranking do servidor').setEmoji('🏆').setStyle(ButtonStyle.Secondary),
      ));
    }
    await interaction.reply(cardMessage(card));
  },
};
