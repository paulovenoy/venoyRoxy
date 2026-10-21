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
      const remainingMs = cooldown - (now - lastDaily);
      const hours = Math.floor(remainingMs / (1000 * 60 * 60));
      const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));

      await interaction.editReply({
        content: `⏳ Você já resgatou suas **RoxyCoins** diárias hoje! Volte em **${hours}h ${minutes}m**.`,
      });
      return;
    }

    const reward = Math.floor(Math.random() * 500) + 500; // 500 - 1000 RoxyCoins
    const newBalance = await context.economyStore.addCoins(interaction.guildId, interaction.user.id, reward);

    await context.economyStore.updateProfile(interaction.guildId, interaction.user.id, (p) => ({
      ...p,
      lastDaily: new Date().toISOString(),
      dailyStreak: (p.dailyStreak || 0) + 1,
    }));

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🪙 RoxyCoins Diárias Resgatadas!')
      .setDescription(
        `Você recebeu **🪙 ${reward.toLocaleString('pt-BR')} RoxyCoins**!\n\n` +
          `**Novo Saldo:** 🪙 ${newBalance.toLocaleString('pt-BR')} RoxyCoins`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
