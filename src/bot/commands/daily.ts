import { SlashCommandBuilder, EmbedBuilder, InteractionContextType, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const daily: BotCommand = {
  key: 'daily',
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('Resgata suas RoxyCoins diárias')
    .setContexts(InteractionContextType.Guild),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const profile = context.economyStore.getProfile(interaction.guildId, interaction.user.id);
    const now = Date.now();
    const lastDaily = profile.lastDaily ? new Date(profile.lastDaily).getTime() : 0;
    const cooldown = 24 * 60 * 60 * 1000;

    if (now - lastDaily < cooldown) {
      await interaction.editReply({ content: `⏳ Suas RoxyCoins diárias liberam <t:${Math.ceil((lastDaily + cooldown) / 1000)}:R>.` });
      return;
    }

    const reward = Math.floor(Math.random() * 500) + 500; // 500 - 1000 RoxyCoins
    const updated = await context.economyStore.updateProfile(interaction.guildId, interaction.user.id, (p) => ({
      ...p,
      balance: p.balance + reward,
      lastDaily: new Date(now).toISOString(),
      dailyStreak: (p.dailyStreak || 0) + 1,
    }));

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🪙 RoxyCoins Diárias Resgatadas!')
      .setDescription(
        `Você recebeu **🪙 ${reward.toLocaleString('pt-BR')} RoxyCoins**!\n\n` +
          `**Novo Saldo:** 🪙 ${updated.balance.toLocaleString('pt-BR')} RoxyCoins`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
