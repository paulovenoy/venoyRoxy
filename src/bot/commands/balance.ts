import { SlashCommandBuilder, EmbedBuilder, InteractionContextType } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const saldo: BotCommand = {
  key: 'saldo',
  data: new SlashCommandBuilder()
    .setName('saldo')
    .setDescription('Consulta seu saldo ou de outro membro em RoxyCoins')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro a consultar (opcional)')),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    await interaction.deferReply();

    const targetUser = interaction.options.getUser('usuario') ?? interaction.user;
    const balance = context.economyStore.getBalance(interaction.guildId, targetUser.id);
    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle(`🪙 Carteira de RoxyCoins — ${targetUser.username}`)
      .setThumbnail(targetUser.displayAvatarURL())
      .setDescription(`**Saldo Atual:** 🪙 **${balance.toLocaleString('pt-BR')} RoxyCoins**`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
