import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Interaction } from 'discord.js';
import type { BotCommand, CommandContext } from '../../types.js';
import { cardMessage, cardText, numberPt, roxyCard } from '../cards.js';

const pageSize = 10;
const medals = ['🥇', '🥈', '🥉'];

function leaderboard(context: CommandContext, guildId: string, guildName: string, ownerId: string, requestedPage: number) {
  const { rows, page, pageCount } = context.levelStore.getLeaderboardPage(guildId, requestedPage, pageSize);
  const card = roxyCard(context.store.get(guildId).defaultEmbedColor, 'Ranking de XP', cardText(guildName));
  if (!rows.length) {
    card.addTextDisplayComponents((text) => text.setContent('Ainda não há XP registrado neste servidor. Converse no chat para começar.'));
    return cardMessage(card);
  }

  const start = (page - 1) * pageSize;
  card.addTextDisplayComponents((text) => text.setContent(rows.map((row, index) => {
    const position = start + index;
    return `${medals[position] ?? `**#${position + 1}**`} <@${row.userId}> · Nível **${row.level}** · ${numberPt.format(row.xp)} XP`;
  }).join('\n')));

  if (pageCount > 1) {
    const button = (target: number, label: string, disabled: boolean) => new ButtonBuilder()
      .setCustomId(`roxy:xp:${ownerId}:page:${target}`).setLabel(label)
      .setStyle(ButtonStyle.Secondary).setDisabled(disabled);
    card.addTextDisplayComponents((text) => text.setContent(`-# Página ${page} de ${pageCount}`))
      .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
        button(page - 1, 'Anterior', page === 1),
        button(page + 1, 'Próxima', page === pageCount),
      ));
  }
  return cardMessage(card);
}

export async function handleRanking(interaction: Interaction, context: CommandContext): Promise<boolean> {
  if (!interaction.isButton() || !interaction.customId.startsWith('roxy:xp:') || !interaction.guild) return false;
  const [, , ownerId, action, page] = interaction.customId.split(':');
  if (interaction.user.id !== ownerId || !context.store.get(interaction.guild.id).commands.top) {
    await interaction.reply({ content: 'Use /top para abrir sua própria lista se o comando estiver ativo.', flags: MessageFlags.Ephemeral });
    return true;
  }
  const message = leaderboard(context, interaction.guild.id, interaction.guild.name, ownerId, Number(page) || 1);
  if (action === 'open') {
    await interaction.reply({ ...message, flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] });
  } else {
    await interaction.update(message);
  }
  return true;
}

export const top: BotCommand = {
  key: 'top',
  data: new SlashCommandBuilder().setName('top').setDescription('Veja quem tem mais XP e navegue pelo ranking do servidor.')
    .addIntegerOption((opt) => opt.setName('pagina').setDescription('Página inicial do ranking').setMinValue(1)),
  async execute(interaction, context) {
    if (!interaction.guild) return;
    await interaction.reply(leaderboard(
      context, interaction.guild.id, interaction.guild.name, interaction.user.id, interaction.options.getInteger('pagina') ?? 1,
    ));
  },
};
