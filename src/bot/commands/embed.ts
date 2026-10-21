import {
  ChannelType,
  InteractionContextType,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

const hexColorPattern = /^#[0-9A-Fa-f]{6}$/;

export const embedCommand: BotCommand = {
  key: 'embed',
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Envia uma mensagem embed personalizada.')
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal onde o embed será enviado.')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('titulo').setDescription('Título do embed.').setMaxLength(256).setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName('descricao')
        .setDescription('Conteúdo principal do embed.')
        .setMaxLength(4000)
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('cor').setDescription('Cor hexadecimal, por exemplo: #5865F2.'),
    )
    .addStringOption((option) =>
      option.setName('rodape').setDescription('Texto do rodapé.').setMaxLength(2048),
    )
    .addStringOption((option) =>
      option.setName('imagem').setDescription('URL HTTPS de uma imagem.'),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) {
      await interaction.reply({
        content: 'Este comando só pode ser usado em um servidor.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const channelOption = interaction.options.getChannel('canal', true);
    const channel = await interaction.guild.channels.fetch(channelOption.id).catch(() => null);

    if (!channel || !channel.isTextBased() || !('send' in channel)) {
      await interaction.reply({
        content: 'O canal selecionado não aceita mensagens ou não foi encontrado.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const title = interaction.options.getString('titulo', true);
    const description = interaction.options.getString('descricao', true);
    const requestedColor = interaction.options.getString('cor');
    const footer = interaction.options.getString('rodape');
    const image = interaction.options.getString('imagem');
    const settings = context.store.get(interaction.guildId);

    if (requestedColor && !hexColorPattern.test(requestedColor)) {
      await interaction.reply({
        content: 'A cor precisa estar no formato hexadecimal, como `#5865F2`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (image) {
      if (image.length > 2048) {
        await interaction.reply({
          content: 'A URL da imagem não pode ultrapassar 2048 caracteres.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      try {
        const parsed = new URL(image);
        if (parsed.protocol !== 'https:') throw new Error('URL não segura');
      } catch {
        await interaction.reply({
          content: 'A imagem precisa ser uma URL HTTPS válida.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
    }

    const embed = new EmbedBuilder()
      .setColor((requestedColor ?? settings.defaultEmbedColor) as `#${string}`)
      .setTitle(title)
      .setDescription(description)
      .setTimestamp();

    if (footer) embed.setFooter({ text: footer });
    if (image) embed.setImage(image);

    await channel.send({ embeds: [embed] });
    await interaction.reply({
      content: `Embed enviado com sucesso em ${channel}.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
