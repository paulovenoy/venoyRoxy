import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const resgatargift: BotCommand = {
  key: 'resgatargift',
  data: new SlashCommandBuilder()
    .setName('resgatargift')
    .setDescription('Resgata um código de presente para receber RoxyCoins')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((opt) =>
      opt.setName('codigo').setDescription('Código do gift').setRequired(true),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const code = interaction.options.getString('codigo', true);
    const giftData = context.giftStore.findByCode(interaction.guildId, code);

    if (!giftData) {
      await interaction.editReply({ content: '❌ Código de gift inválido ou não encontrado.' });
      return;
    }

    if (giftData.maxUses > 0 && giftData.usedCount >= giftData.maxUses) {
      await interaction.editReply({ content: '❌ Este código de gift já atingiu o limite máximo de resgates.' });
      return;
    }

    if (giftData.usedBy.includes(interaction.user.id)) {
      await interaction.editReply({ content: '❌ Você já resgatou este gift anteriormente.' });
      return;
    }

    const success = await context.giftStore.redeemGift(giftData.id, interaction.user.id);
    if (!success) {
      await interaction.editReply({ content: '❌ Não foi possível resgatar o gift.' });
      return;
    }

    await context.economyStore.addCoins(interaction.guildId, interaction.user.id, giftData.amount);
    const newBalance = context.economyStore.getBalance(interaction.guildId, interaction.user.id);

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🎉 Gift Resgatado com Sucesso!')
      .setDescription(
        `Você resgatou o código \`${giftData.code}\` e recebeu **🪙 ${giftData.amount.toLocaleString('pt-BR')} RoxyCoins**!\n\n` +
          `**Novo Saldo:** 🪙 ${newBalance.toLocaleString('pt-BR')} RoxyCoins`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
