import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, cardText, roxyCard, roxyEmbedColor } from '../cards.js';

export const avatar: BotCommand = {
  key: 'avatar',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('avatar').setDescription('Mostra o avatar em alta resolução.')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuário a consultar. Padrão: você.')),
  async execute(interaction, { store }) {
    const user = interaction.options.getUser('usuario') ?? interaction.user;
    const member = interaction.guild?.members.cache.get(user.id);
    const settings = interaction.guildId ? store.get(interaction.guildId) : undefined;
    const global = user.displayAvatarURL({ size: 4096 });
    const image = member?.displayAvatarURL({ size: 4096 }) ?? global;

    const card = roxyCard(settings?.defaultEmbedColor ?? roxyEmbedColor, cardText(member?.displayName ?? user.displayName),
      image === global ? 'Avatar da conta' : 'Avatar neste servidor');
    card.addMediaGalleryComponents(new MediaGalleryBuilder().addItems((item) => item.setURL(image).setDescription('Avatar do Discord')));
    const links = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Abrir imagem').setURL(image),
    );
    if (global !== image) links.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Avatar global').setURL(global));
    await interaction.reply(cardMessage(card.addActionRowComponents(links)));
  },
};
