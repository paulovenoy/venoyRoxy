import { SlashCommandBuilder, EmbedBuilder, InteractionContextType, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const trabalhar: BotCommand = {
  key: 'trabalhar',
  data: new SlashCommandBuilder()
    .setName('trabalhar')
    .setDescription('Trabalha no servidor para receber RoxyCoins')
    .setContexts(InteractionContextType.Guild),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const profile = context.economyStore.getProfile(interaction.guildId, interaction.user.id);
    const now = Date.now();
    const lastWork = profile.lastWork ? new Date(profile.lastWork).getTime() : 0;
    const cooldown = 60 * 60 * 1000; // 1 hour

    if (now - lastWork < cooldown) {
      await interaction.editReply({ content: `💙 Segura aí, você pode tentar de novo <t:${Math.ceil((lastWork + cooldown) / 1000)}:R>. 🔹` });
      return;
    }

    const jobs = [
      'desenvolveu um bot para o servidor',
      'organizou os canais de texto',
      'moderou as conversas no chat',
      'atendeu chamados no suporte',
      'ajudou novos membros na comunidade',
    ];
    const randomJob = jobs[Math.floor(Math.random() * jobs.length)];
    const earnings = Math.floor(Math.random() * 300) + 150; // 150 - 450 RoxyCoins

    const updated = await context.economyStore.updateProfile(interaction.guildId, interaction.user.id, (p) => ({
      ...p,
      balance: p.balance + earnings,
      lastWork: new Date(now).toISOString(),
    }));

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('💼 Trabalho Concluído!')
      .setDescription(
        `Você ${randomJob} e ganhou **🪙 ${earnings.toLocaleString('pt-BR')} RoxyCoins**!\n\n` +
          `**Novo Saldo:** 🪙 ${updated.balance.toLocaleString('pt-BR')} RoxyCoins`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
