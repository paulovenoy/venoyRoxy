import { roxyEmbedColor } from '../../lib/brand.js';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { dashboardUrl, supportInstructions, takePrivateCooldown } from '../private-assistant.js';
import { robloxReply } from '../roblox-card.js';

export const roblox: BotCommand = {
  key: 'roblox',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('roblox').setDescription('Consulta o perfil público de um usuário do Roblox.')
    .addStringOption((option) => option.setName('perfil').setDescription('@username, ID numérico ou link do perfil')
      .setMaxLength(180).setRequired(true)),
  async execute(interaction, { store }) {
    const flags = interaction.inGuild() ? MessageFlags.Ephemeral : undefined;
    if (!takePrivateCooldown(interaction.user.id)) {
      await interaction.reply({ content: 'Aguarde alguns segundos antes de consultar outro perfil.', ...(flags ? { flags } : {}) });
      return;
    }
    await interaction.deferReply(flags ? { flags } : {});
    const color = interaction.guildId ? store.get(interaction.guildId).defaultEmbedColor : undefined;
    await interaction.editReply(await robloxReply(interaction.options.getString('perfil', true), interaction.user.id, color));
  },
};

export const painel: BotCommand = {
  key: 'painel',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('painel').setDescription('Abre o painel web da Roxy para gerenciar seu servidor.'),
  async execute(interaction) {
    const flags = interaction.inGuild() ? { flags: MessageFlags.Ephemeral as const } : {};
    const url = dashboardUrl(interaction.guildId ? `/dashboard/guild/${interaction.guildId}` : '/dashboard');
    if (!url) {
      await interaction.reply({ content: 'O endereço HTTPS do painel ainda não foi configurado.', ...flags });
      return;
    }

    const button = new ButtonBuilder().setLabel('Abrir painel web').setStyle(ButtonStyle.Link).setURL(url);
    await interaction.reply({
      content: 'Entre com sua conta Discord com permissão de **Gerenciar Servidor**.',
      components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)],
      ...flags,
    });
  },
};

export const suporte: BotCommand = {
  key: 'suporte',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('suporte').setDescription('Mostra como abrir e acompanhar um ticket de suporte.'),
  async execute(interaction) {
    await interaction.reply({
      ...supportInstructions(),
      ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}),
    });
  },
};

export const status: BotCommand = {
  key: 'status',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('status').setDescription('Mostra a conexão e há quanto tempo a Roxy está online.'),
  async execute(interaction) {
    const { client } = interaction;
    const ping = client.ws.ping;
    const embed = new EmbedBuilder().setColor(roxyEmbedColor).setTitle('Status da Roxy')
      .addFields({ name: 'Discord', value: client.isReady() ? 'Conectado' : 'Reconectando', inline: true });
    if (ping >= 0) embed.addFields({ name: 'Latência', value: `${Math.round(ping)} ms`, inline: true });
    if (client.readyTimestamp) embed.addFields({ name: 'Online desde', value: `<t:${Math.floor(client.readyTimestamp / 1000)}:R>`, inline: true });
    await interaction.reply({ embeds: [embed], ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}) });
  },
};
