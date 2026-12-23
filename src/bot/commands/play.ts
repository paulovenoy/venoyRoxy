import { randomInt } from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Interaction } from 'discord.js';
import type { BotCommand, CommandContext, HexColor } from '../../types.js';
import { cardMessage, cardText, roxyCard } from '../cards.js';
import { roxyEmbedColor } from '../../lib/brand.js';

export const dado: BotCommand = {
  key: 'dado', inDirectMessages: true,
  data: new SlashCommandBuilder().setName('dado').setDescription('Rola dados para jogos, sorteios e decisões.')
    .addIntegerOption((opt) => opt.setName('lados').setDescription('Lados de cada dado. Padrão: 6').setMinValue(2).setMaxValue(100))
    .addIntegerOption((opt) => opt.setName('quantidade').setDescription('Quantidade de dados. Padrão: 1').setMinValue(1).setMaxValue(10)),
  async execute(interaction, { store }) {
    const sides = interaction.options.getInteger('lados') ?? 6;
    const count = interaction.options.getInteger('quantidade') ?? 1;
    const rolls = Array.from({ length: count }, () => randomInt(1, sides + 1));
    const sum = rolls.reduce((a, b) => a + b, 0);
    const color = interaction.guildId ? store.get(interaction.guildId).defaultEmbedColor : roxyEmbedColor;
    const card = roxyCard(color, '🎲 Rolagem de dados', `**${count}d${sides}** · ${cardText(interaction.user.displayName)}`)
      .addTextDisplayComponents((text) => text.setContent(`**Rolagens** ${rolls.join(' · ')}\n**Total** ${sum}`));
    await interaction.reply(cardMessage(card));
  },
};

export const escolher: BotCommand = {
  key: 'escolher', inDirectMessages: true,
  data: new SlashCommandBuilder().setName('escolher').setDescription('Sorteia uma opção da sua lista.')
    .addStringOption((opt) => opt.setName('opcoes').setDescription('Separe de 2 a 12 opções com vírgulas').setMaxLength(400).setRequired(true)),
  async execute(interaction, { store }) {
    const choices = [...new Set(interaction.options.getString('opcoes', true).split(',').map((part) => part.trim()).filter(Boolean))];
    if (choices.length < 2 || choices.length > 12) {
      await interaction.reply({ content: 'Digite de 2 a 12 opções diferentes separadas por vírgulas.', ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}) });
      return;
    }
    const choice = choices[randomInt(choices.length)]!;
    const color = interaction.guildId ? store.get(interaction.guildId).defaultEmbedColor : roxyEmbedColor;
    const card = roxyCard(color, 'Escolha da Roxy', `Sorteio entre ${choices.length} opções`)
      .addTextDisplayComponents((text) => text.setContent(`**${cardText(choice, 320)}**`));
    await interaction.reply(cardMessage(card));
  },
};

const moves = ['Pedra', 'Papel', 'Tesoura'] as const;
const emoji = ['🪨', '📄', '✂️'] as const;
type Duel = { players: [string, string]; turns: [number?, number?]; expires: number; color: HexColor };
const duels = new Map<string, Duel>();

export const duelo: BotCommand = {
  key: 'duelo',
  data: new SlashCommandBuilder().setName('duelo').setDescription('Desafie um membro no pedra, papel ou tesoura.')
    .addUserOption((opt) => opt.setName('usuario').setDescription('Pessoa que você quer desafiar').setRequired(true)),
  async execute(interaction, { store }) {
    const rival = interaction.options.getUser('usuario', true);
    if (!interaction.guildId || rival.bot || rival.id === interaction.user.id) {
      await interaction.reply({ content: 'Escolha outra pessoa para o duelo.', flags: MessageFlags.Ephemeral });
      return;
    }
    for (const [id, game] of duels) if (game.expires <= Date.now()) duels.delete(id);
    if (duels.size >= 200) {
      await interaction.reply({ content: 'Há muitos duelos abertos. Aguarde alguns minutos.', flags: MessageFlags.Ephemeral });
      return;
    }
    const game: Duel = {
      players: [interaction.user.id, rival.id], turns: [], expires: Date.now() + 5 * 60_000,
      color: store.get(interaction.guildId).defaultEmbedColor,
    };
    duels.set(interaction.id, game);
    try {
      const card = roxyCard(game.color, 'Pedra, papel ou tesoura', `<@${game.players[0]}> × <@${game.players[1]}>`);
      card.addTextDisplayComponents((text) => text.setContent(`Façam suas escolhas até <t:${Math.floor(game.expires / 1000)}:R>. A jogada de cada pessoa fica oculta até o resultado.`));
      card.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(moves.map((move, index) =>
        new ButtonBuilder().setCustomId(`roxy:duel:${interaction.id}:${index}`).setLabel(move).setEmoji(emoji[index]!)
          .setStyle(ButtonStyle.Secondary),
      )));
      await interaction.reply(cardMessage(card));
    } catch (error) {
      duels.delete(interaction.id);
      throw error;
    }
  },
};

export async function handleDuel(interaction: Interaction, context: CommandContext) {
  if (!interaction.isButton() || !interaction.guildId || !interaction.customId.startsWith('roxy:duel:')) return false;
  const [, , id, choice] = interaction.customId.split(':');
  const game = id && duels.get(id);
  if (!game || game.expires <= Date.now() || !context.store.get(interaction.guildId).commands.duelo) {
    await interaction.reply({ content: 'Este duelo foi encerrado. Abra outro com /duelo.', flags: MessageFlags.Ephemeral });
    return true;
  }
  const index = game.players.indexOf(interaction.user.id);
  const turn = Number(choice);
  if ((index !== 0 && index !== 1) || !Number.isInteger(turn) || !moves[turn]) {
    await interaction.reply({ content: 'Somente as duas pessoas desafiadas podem jogar.', flags: MessageFlags.Ephemeral });
    return true;
  }
  if (game.turns[index] !== undefined) {
    await interaction.reply({ content: 'Sua jogada já está registrada.', flags: MessageFlags.Ephemeral });
    return true;
  }
  game.turns[index] = turn;
  const [first, second] = game.turns;
  if (first === undefined || second === undefined) {
    await interaction.reply({ content: `Você escolheu **${moves[turn]}**. Aguardando a outra pessoa.`, flags: MessageFlags.Ephemeral });
    return true;
  }
  duels.delete(id);
  const winner = first === second ? undefined : game.players[(first - second + 3) % 3 === 1 ? 0 : 1];
  const card = roxyCard(game.color, 'Resultado do duelo', winner ? `🏆 <@${winner}> venceu` : '🤝 Empate')
    .addTextDisplayComponents((text) => text.setContent(
      `<@${game.players[0]}> · ${emoji[first]} **${moves[first]}**\n<@${game.players[1]}> · ${emoji[second]} **${moves[second]}**`,
    ));
  await interaction.update(cardMessage(card));
  return true;
}
