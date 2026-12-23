import { SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, cardText, numberPt, roxyCard } from '../cards.js';

export const saldo: BotCommand = {
  key: 'saldo',
  data: new SlashCommandBuilder().setName('saldo').setDescription('Consulta o saldo de RoxyCoins de um membro.')
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro a consultar. Padrão: você.')),
  async execute(interaction, { economyStore, store }) {
    if (!interaction.guildId) return;
    const user = interaction.options.getUser('usuario') ?? interaction.user;
    const profile = economyStore.getProfile(interaction.guildId, user.id);
    const color = store.get(interaction.guildId).defaultEmbedColor;
    const card = roxyCard(color, 'Carteira de RoxyCoins', cardText(user.displayName), user.displayAvatarURL({ size: 128 }));
    card.addTextDisplayComponents((text) => text.setContent(`🪙 **${numberPt.format(profile.balance)} RoxyCoins**`));
    if (user.id === interaction.user.id) {
      const lastDaily = Date.parse(profile.lastDaily);
      const next = lastDaily + 86_400_000;
      if (Number.isFinite(next) && next > Date.now()) {
        card.addTextDisplayComponents((text) => text.setContent(`Recompensa diária disponível <t:${Math.ceil(next / 1000)}:R>.`));
      }
    }
    await interaction.reply(cardMessage(card));
  },
};
