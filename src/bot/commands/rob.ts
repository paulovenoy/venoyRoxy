import { roxyEmbedColor } from '../../lib/brand.js';
import { SlashCommandBuilder, EmbedBuilder, InteractionContextType, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const roubar: BotCommand = {
  key: 'roubar',
  data: new SlashCommandBuilder()
    .setName('roubar')
    .setDescription('Tenta roubar RoxyCoins de outro membro')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Vítima do assalto').setRequired(true)),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetUser = interaction.options.getUser('usuario', true);

    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({ content: '❌ Você não pode roubar a si mesmo.' });
      return;
    }

    if (targetUser.bot) {
      await interaction.editReply({ content: '❌ Você não pode roubar bots.' });
      return;
    }

    const profile = context.economyStore.getProfile(interaction.guildId, interaction.user.id);
    const now = Date.now();
    const lastRob = profile.lastRob ? new Date(profile.lastRob).getTime() : 0;
    const cooldown = 2 * 60 * 60 * 1000; // 2 hours

    if (now - lastRob < cooldown) {
      const remainingMs = cooldown - (now - lastRob);
      const hours = Math.floor(remainingMs / (1000 * 60 * 60));
      const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));

      await interaction.editReply({
        content: `⏳ A polícia está atrás de você! Aguarde **${hours}h ${minutes}m** para tentar outro assalto.`,
      });
      return;
    }

    const targetBalance = context.economyStore.getBalance(interaction.guildId, targetUser.id);
    if (targetBalance < 200) {
      await interaction.editReply({ content: `❌ ${targetUser.username} tem muito poucas RoxyCoins para valer a pena roubar.` });
      return;
    }

    await context.economyStore.updateProfile(interaction.guildId, interaction.user.id, (p) => ({
      ...p,
      lastRob: new Date().toISOString(),
    }));

    const success = Math.random() < 0.45; // 45% success rate
    const settings = context.store.get(interaction.guildId);

    if (success) {
      const stolen = Math.floor(targetBalance * (Math.random() * 0.3 + 0.1)); // 10% - 40% of target balance
      const transfer = await context.economyStore.transferCoins(interaction.guildId, targetUser.id, interaction.user.id, stolen);
      if (!transfer.transferred) {
        await interaction.editReply({ content: 'O saldo do membro mudou antes do fim da tentativa. Nenhuma RoxyCoin foi transferida.' });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🥷 Assalto Bem-Sucedido!')
        .setDescription(`Você roubou **🪙 ${stolen.toLocaleString('pt-BR')} RoxyCoins** da carteira de ${targetUser}!`)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } else {
      const fine = Math.min(context.economyStore.getBalance(interaction.guildId, interaction.user.id), Math.floor(Math.random() * 200) + 100);
      await context.economyStore.removeCoins(interaction.guildId, interaction.user.id, fine);

      const embed = new EmbedBuilder()
        .setColor(roxyEmbedColor)
        .setTitle('🚨 Você foi Pego em Flagrante!')
        .setDescription(`A polícia te prendeu tentando roubar ${targetUser} e você pagou **🪙 ${fine.toLocaleString('pt-BR')} RoxyCoins** de fiança.`)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }
  },
};
