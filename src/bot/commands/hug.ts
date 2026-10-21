import { SlashCommandBuilder, EmbedBuilder, InteractionContextType } from 'discord.js';
import type { BotCommand } from '../../types.js';

const hugGifs = [
  'https://media.tenor.com/kCZvBsn3mE8AAAAC/hug-anime.gif',
  'https://media.tenor.com/7o2DzG-pngAAAAAC/anime-hug.gif',
  'https://media.tenor.com/2b_oO7T0G3gAAAAC/anime-hug.gif',
  'https://media.tenor.com/jQ0v_F7V04AAAAAC/anime-hug.gif',
  'https://media.tenor.com/n14aV_B6-Y8AAAAC/anime-hug.gif',
];

export const abracar: BotCommand = {
  key: 'abracar',
  data: new SlashCommandBuilder()
    .setName('abracar')
    .setDescription('Dê um abraço carinhoso em alguém no servidor')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Pessoa que você quer abraçar').setRequired(true)),
  async execute(interaction, context) {
    if (!interaction.guild) return;

    await interaction.deferReply();

    const targetUser = interaction.options.getUser('usuario', true);
    const settings = context.store.get(interaction.guild.id);
    const randomGif = hugGifs[Math.floor(Math.random() * hugGifs.length)]!;

    const isSelf = targetUser.id === interaction.user.id;
    const description = isSelf
      ? `${interaction.user} deu um abraço em si mesmo(a)! 🤗`
      : `${interaction.user} deu um abraço super quentinho e carinhoso em ${targetUser}! 🤗❤️`;

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setDescription(description)
      .setImage(randomGif)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
