import {
  ChannelType, EmbedBuilder, InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
} from 'discord.js';
import type { BotCommand } from '../../types.js';
import { logger } from '../../lib/logger.js';
import { readTemplates, templateChannel, templateMessage } from '../templates.js';

export const templateCommand: BotCommand = {
  key: 'template',
  data: new SlashCommandBuilder().setName('template').setDescription('Lista e publica as mensagens oficiais da Venoy.')
    .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) => sub.setName('listar').setDescription('Mostra os modelos e seus canais configurados.'))
    .addSubcommand((sub) => sub.setName('enviar').setDescription('Publica uma mensagem em um canal de texto ou anúncios.')
      .addStringOption((opt) => opt.setName('chave').setDescription('Chave do modelo, por exemplo atendimento').setMaxLength(32).setRequired(true))
      .addChannelOption((opt) => opt.setName('canal').setDescription('Destino alternativo. Por padrão, usa o canal configurado.')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand((sub) => sub.setName('todos').setDescription('Reenvia todas as mensagens aos canais configurados.')),

  async execute(interaction, { store }) {
    const guild = interaction.guild;
    if (!guild) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const action = interaction.options.getSubcommand();
    const config = await readTemplates();
    const { defaultEmbedColor } = store.get(guild.id);
    if (action === 'listar') {
      const listing = config.templates.map((template) =>
        `\`${template.key}\` · ${guild.id === config.guildId ? `<#${template.channelId}>` : template.channelName}`,
      ).join('\n');
      await interaction.editReply({
        embeds: [new EmbedBuilder().setColor(defaultEmbedColor).setTitle('Mensagens oficiais').setDescription(listing)],
        allowedMentions: { parse: [] },
      });
      return;
    }

    if (action === 'enviar') {
      const key = interaction.options.getString('chave', true).trim().toLowerCase();
      const template = config.templates.find((entry) => entry.key === key);
      if (!template) {
        await interaction.editReply('Modelo não encontrado. Use **/template listar**.');
        return;
      }
      const override = interaction.options.getChannel('canal');
      if (!override && guild.id !== config.guildId) {
        await interaction.editReply('Escolha um canal de destino deste servidor.');
        return;
      }
      const channel = await templateChannel(guild, override?.id ?? template.channelId);
      const sent = await channel.send(templateMessage(template, config, defaultEmbedColor));
      await interaction.editReply({ content: `Publicado em <#${channel.id}>. [Abrir mensagem](${sent.url})`, allowedMentions: { parse: [] } });
      return;
    }

    if (guild.id !== config.guildId) {
      await interaction.editReply('O envio em lote está disponível apenas no servidor dos canais configurados.');
      return;
    }

    let published = 0;
    const failed: string[] = [];
    for (const template of config.templates) {
      try {
        const channel = await templateChannel(guild, template.channelId);
        await channel.send(templateMessage(template, config, defaultEmbedColor));
        published++;
      } catch (error) {
        failed.push(`<#${template.channelId}>`);
        logger.warn(`Falha ao reenviar template ${template.key}.`, error);
      }
    }

    await interaction.editReply({
      content: `**${published}/${config.templates.length}** mensagens reenviadas.`
        + (failed.length ? `\nConfira acesso e permissões em ${failed.join(', ')}.` : ''),
      allowedMentions: { parse: [] },
    });
  },
};
