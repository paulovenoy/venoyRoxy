import { SlashCommandBuilder, EmbedBuilder, InteractionContextType, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const pay: BotCommand = {
  key: 'pay',
  data: new SlashCommandBuilder()
    .setName('pay')
    .setDescription('Transfere RoxyCoins para outro membro')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro que receberá').setRequired(true))
    .addIntegerOption((opt) => opt.setName('quantidade').setDescription('Quantidade de RoxyCoins').setMinValue(1).setRequired(true)),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);
    const amount = interaction.options.getInteger('quantidade', true);

    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({ content: '❌ Você não pode transferir RoxyCoins para você mesmo.' });
      return;
    }

    if (targetUser.bot) {
      await interaction.editReply({ content: '❌ Você não pode transferir RoxyCoins para bots.' });
      return;
    }

    const result = await context.economyStore.transferCoins(interaction.guildId, interaction.user.id, targetUser.id, amount);
    if (!result.transferred) {
      await interaction.editReply({ content: `❌ Saldo insuficiente! Você possui 🪙 **${result.balance.toLocaleString('pt-BR')} RoxyCoins**.` });
      return;
    }

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('💸 Transferência Realizada!')
      .setDescription(
        `Você transferiu **🪙 ${amount.toLocaleString('pt-BR')} RoxyCoins** para ${targetUser}.\n\n` +
          `**Seu Novo Saldo:** 🪙 ${result.balance.toLocaleString('pt-BR')} RoxyCoins`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
