import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const anunciar: BotCommand = {
  key: 'anunciar',
  data: new SlashCommandBuilder()
    .setName('anunciar')
    .setDescription('Envia um anúncio oficial em um canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal de destino')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('titulo').setDescription('Título do anúncio').setMaxLength(256).setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('mensagem').setDescription('Mensagem do anúncio').setMaxLength(4000).setRequired(true),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channelOption = interaction.options.getChannel('canal', true);
    const canal = await interaction.guild.channels.fetch(channelOption.id).catch(() => null);

    if (!canal || !canal.isTextBased() || !('send' in canal)) {
      await interaction.editReply({ content: '❌ Canal inválido.' });
      return;
    }

    const titulo = interaction.options.getString('titulo', true);
    const mensagem = interaction.options.getString('mensagem', true);
    const settings = context.store.get(interaction.guildId);

    const guildIcon = interaction.guild.iconURL();
    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle(`📢 ${titulo}`)
      .setDescription(mensagem)
      .setFooter(guildIcon ? { text: interaction.guild.name, iconURL: guildIcon } : { text: interaction.guild.name })
      .setTimestamp();

    await (canal as TextChannel).send({ embeds: [embed] });
    await interaction.editReply({ content: `✅ Anúncio publicado com sucesso em ${canal}!` });
  },
};
