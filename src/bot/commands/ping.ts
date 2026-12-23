import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, roxyCard, roxyEmbedColor } from '../cards.js';

export const pingCommand: BotCommand = {
  key: 'ping',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('ping').setDescription('Mede a latência da Roxy e da conexão com o Discord.'),
  async execute(interaction, { store }) {
    await interaction.deferReply(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {});
    const latency = Date.now() - interaction.createdTimestamp;
    const ping = interaction.client.ws.ping;
    const color = interaction.guildId ? store.get(interaction.guildId).defaultEmbedColor : roxyEmbedColor;
    const card = roxyCard(color, 'Latência da Roxy', 'Medição deste comando')
      .addTextDisplayComponents((text) => text.setContent(`**Resposta** ${latency} ms · **Conexão Discord** ${ping >= 0 ? `${Math.round(ping)} ms` : 'indisponível'}`));
    await interaction.editReply(cardMessage(card));
  },
};
