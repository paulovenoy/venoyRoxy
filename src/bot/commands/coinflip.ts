import { roxyEmbedColor } from '../../lib/brand.js';
import { SlashCommandBuilder, EmbedBuilder, InteractionContextType, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const coinflip: BotCommand = {
  key: 'coinflip',
  data: new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Aposta suas RoxyCoins em cara ou coroa')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((opt) =>
      opt
        .setName('escolha')
        .setDescription('Sua escolha (cara ou coroa)')
        .setRequired(true)
        .addChoices({ name: 'Cara', value: 'cara' }, { name: 'Coroa', value: 'coroa' }),
    )
    .addIntegerOption((opt) =>
      opt.setName('aposta').setDescription('Quantidade de RoxyCoins a apostar').setMinValue(10).setRequired(true),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const choice = interaction.options.getString('escolha', true);
    const bet = interaction.options.getInteger('aposta', true);

    const balance = context.economyStore.getBalance(interaction.guildId, interaction.user.id);
    if (balance < bet) {
      await interaction.editReply({ content: `❌ Saldo insuficiente! Você possui 🪙 **${balance.toLocaleString('pt-BR')} RoxyCoins**.` });
      return;
    }

    const result = Math.random() < 0.5 ? 'cara' : 'coroa';
    const won = choice === result;
    const settings = context.store.get(interaction.guildId);

    if (won) {
      await context.economyStore.addCoins(interaction.guildId, interaction.user.id, bet);
      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🪙 Cara ou Coroa — VOCÊ GANHOU!')
        .setDescription(
          `A moeda deu **${result.toUpperCase()}**!\n` +
            `Você acertou e ganhou **🪙 ${bet.toLocaleString('pt-BR')} RoxyCoins**!\n\n` +
            `**Novo Saldo:** 🪙 ${(balance + bet).toLocaleString('pt-BR')} RoxyCoins`,
        )
        .setTimestamp();
      await interaction.editReply({ embeds: [embed] });
    } else {
      await context.economyStore.removeCoins(interaction.guildId, interaction.user.id, bet);
      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🪙 Cara ou Coroa — VOCÊ PERDEU!')
        .setDescription(
          `A moeda deu **${result.toUpperCase()}**!\n` +
            `Você errou e perdeu **🪙 ${bet.toLocaleString('pt-BR')} RoxyCoins**.\n\n` +
            `**Novo Saldo:** 🪙 ${(balance - bet).toLocaleString('pt-BR')} RoxyCoins`,
        )
        .setTimestamp();
      await interaction.editReply({ embeds: [embed] });
    }
  },
};
