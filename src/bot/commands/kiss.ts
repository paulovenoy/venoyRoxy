import { SlashCommandBuilder, EmbedBuilder, InteractionContextType } from 'discord.js';
import type { BotCommand } from '../../types.js';

const kissGifs = [
  'https://media.tenor.com/F0-wAWGrbk8AAAAC/anime-kiss.gif',
  'https://media.tenor.com/83pZ_B6aG2IAAAAC/anime-kiss.gif',
  'https://media.tenor.com/vt_2mifWf70AAAAC/anime-kiss.gif',
  'https://media.tenor.com/dn_D2uV2iLIAAAAC/anime-kiss.gif',
  'https://media.tenor.com/n14aV_B6-Y8AAAAC/anime-kiss.gif',
];

export const beijar: BotCommand = {
  key: 'beijar',
  data: new SlashCommandBuilder()
    .setName('beijar')
    .setDescription('Dê um beijo apaixonado em alguém no servidor')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Pessoa que você quer beijar').setRequired(true)),
  async execute(interaction, context) {
    if (!interaction.guild) return;

    await interaction.deferReply();

    const targetUser = interaction.options.getUser('usuario', true);
    const settings = context.store.get(interaction.guild.id);
    const randomGif = kissGifs[Math.floor(Math.random() * kissGifs.length)]!;

    const isSelf = targetUser.id === interaction.user.id;
    const description = isSelf
      ? `${interaction.user} tentou beijar o espelho! 💋`
      : `${interaction.user} deu um beijo muito fofo e especial em ${targetUser}! 💋✨`;

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setDescription(description)
      .setImage(randomGif)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
