import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const avatar: BotCommand = {
  key: 'avatar',
  inDirectMessages: true,
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Mostra o avatar de um usuário')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('O usuário para ver o avatar')
    ),
  async execute(interaction, context) {
    const user = interaction.options.getUser('usuario') || interaction.user;
    const guildSettings = interaction.guildId ? context.store.get(interaction.guildId) : undefined;
    const color = guildSettings?.defaultEmbedColor ?? '#9CDF05';

    const avatarUrl = user.displayAvatarURL({ size: 4096 });
    const pngUrl = user.displayAvatarURL({ extension: 'png', size: 4096 });
    const jpgUrl = user.displayAvatarURL({ extension: 'jpg', size: 4096 });
    const webpUrl = user.displayAvatarURL({ extension: 'webp', size: 4096 });

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(`Avatar de ${user.username}`)
      .setImage(avatarUrl)
      .setDescription(`[PNG](${pngUrl}) | [JPG](${jpgUrl}) | [WEBP](${webpUrl})`);

    await interaction.reply({ embeds: [embed] });
  },
};
