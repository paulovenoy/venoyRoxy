import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextChannel,
} from 'discord.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BotCommand } from '../../types.js';

export const templateCommand: BotCommand = {
  key: 'template',
  data: new SlashCommandBuilder()
    .setName('template')
    .setDescription('Gerencia e envia templates de embeds oficiais da Venoy.')
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('listar')
        .setDescription('Lista todos os templates disponíveis no arquivo de configuração'),
    )
    .addSubcommand((sub) =>
      sub
        .setName('enviar')
        .setDescription('Envia um template específico em um canal')
        .addStringOption((opt) =>
          opt
            .setName('chave')
            .setDescription('A chave do template (ex: termos, bem-vindo, compre-aqui, atendimento...)')
            .setRequired(true),
        )
        .addChannelOption((opt) =>
          opt
            .setName('canal')
            .setDescription('Canal de destino (opcional, por padrão usa o canal configurado no template)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('todos')
        .setDescription('Envia ou atualiza TODOS os templates em seus respectivos canais do servidor'),
    ),

  async execute(interaction, context) {
    if (!interaction.guild) {
      await interaction.reply({ content: '❌ Este comando só pode ser usado em um servidor.', flags: MessageFlags.Ephemeral });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    const configPath = resolve('data/channel-templates.json');

    let config: any;
    try {
      const raw = readFileSync(configPath, 'utf-8');
      config = JSON.parse(raw);
    } catch (e) {
      await interaction.reply({ content: '❌ Erro ao ler o arquivo data/channel-templates.json.', flags: MessageFlags.Ephemeral });
      return;
    }

    // ─── Subcomando: LISTAR ───
    if (subcommand === 'listar') {
      const list = config.templates
        .map((t: any) => `• **${t.key}** -> <#${t.channelId}> (${t.channelName})`)
        .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#A9F504')
        .setTitle('📋 Templates Oficiais Venoy')
        .setDescription(
          `Aqui estão os templates configurados no arquivo \`data/channel-templates.json\`:\n\n${list}\n\n*Use \`/template enviar [chave]\` para postar individualmente ou \`/template todos\` para sincronizar tudo.*`,
        )
        .setFooter({ text: 'Venoy Studio & Store' });

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    // ─── Subcomando: ENVIAR ───
    if (subcommand === 'enviar') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const key = interaction.options.getString('chave', true).toLowerCase();
      const template = config.templates.find((t: any) => t.key.toLowerCase() === key);

      if (!template) {
        await interaction.editReply({
          content: `❌ Template com a chave \`${key}\` não foi encontrado. Use \`/template listar\` para ver as chaves válidas.`,
        });
        return;
      }

      const targetChannelOption = interaction.options.getChannel('canal');
      const targetChannelId = targetChannelOption?.id || template.channelId;
      const channel = await interaction.guild.channels.fetch(targetChannelId).catch(() => null);

      if (!channel || !(channel instanceof TextChannel)) {
        await interaction.editReply({ content: '❌ Canal inválido ou não encontrado para envio.' });
        return;
      }

      const colorHex = (template.embed.color || config.defaultColor || '#A9F504') as `#${string}`;
      const embed = new EmbedBuilder()
        .setColor(colorHex)
        .setTitle(template.embed.title)
        .setDescription(template.embed.description)
        .setTimestamp();

      const thumb = template.embed.thumbnail || config.defaultThumbnail;
      if (thumb) embed.setThumbnail(thumb);
      if (template.embed.image) embed.setImage(template.embed.image);

      if (template.embed.footer) {
        const footerIcon = template.embed.footer.iconURL || thumb;
        embed.setFooter({
          text: template.embed.footer.text,
          ...(footerIcon ? { iconURL: footerIcon } : {}),
        });
      }

      if (template.embed.fields && Array.isArray(template.embed.fields)) {
        for (const f of template.embed.fields) {
          embed.addFields({ name: f.name, value: f.value, inline: Boolean(f.inline) });
        }
      }

      const components: any[] = [];
      if (template.ticketTrigger) {
        components.push(
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId('ticket_open_panel_trigger')
              .setLabel('📩 Abrir Atendimento')
              .setStyle(ButtonStyle.Success)
              .setEmoji('🎫'),
          ),
        );
      }

      if (template.buttons && template.buttons.length > 0) {
        const buttonRow = new ActionRowBuilder<ButtonBuilder>();
        for (const btn of template.buttons) {
          const b = new ButtonBuilder().setLabel(btn.label);
          if (btn.emoji) b.setEmoji(btn.emoji);
          if (btn.url) b.setStyle(ButtonStyle.Link).setURL(btn.url);
          buttonRow.addComponents(b);
        }
        components.push(buttonRow);
      }

      const payload: { embeds: EmbedBuilder[]; components?: any[] } = { embeds: [embed] };
      if (components.length > 0) payload.components = components;

      await channel.send(payload);
      await interaction.editReply({ content: `✅ Template \`${key}\` enviado com sucesso em ${channel}!` });
      return;
    }

    // ─── Subcomando: TODOS ───
    if (subcommand === 'todos') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      let sentCount = 0;

      for (const t of config.templates) {
        const channel = await interaction.guild.channels.fetch(t.channelId).catch(() => null);
        if (!channel || !(channel instanceof TextChannel)) continue;

        const colorHex = (t.embed.color || config.defaultColor || '#A9F504') as `#${string}`;
        const embed = new EmbedBuilder()
          .setColor(colorHex)
          .setTitle(t.embed.title)
          .setDescription(t.embed.description)
          .setTimestamp();

        const thumb = t.embed.thumbnail || config.defaultThumbnail;
        if (thumb) embed.setThumbnail(thumb);
        if (t.embed.image) embed.setImage(t.embed.image);

        if (t.embed.footer) {
          const footerIcon = t.embed.footer.iconURL || thumb;
          embed.setFooter({
            text: t.embed.footer.text,
            ...(footerIcon ? { iconURL: footerIcon } : {}),
          });
        }

        if (t.embed.fields && Array.isArray(t.embed.fields)) {
          for (const f of t.embed.fields) {
            embed.addFields({ name: f.name, value: f.value, inline: Boolean(f.inline) });
          }
        }

        const components: any[] = [];
        if (t.ticketTrigger) {
          components.push(
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder()
                .setCustomId('ticket_open_panel_trigger')
                .setLabel('📩 Abrir Atendimento')
                .setStyle(ButtonStyle.Success)
                .setEmoji('🎫'),
            ),
          );
        }

        if (t.buttons && t.buttons.length > 0) {
          const buttonRow = new ActionRowBuilder<ButtonBuilder>();
          for (const btn of t.buttons) {
            const b = new ButtonBuilder().setLabel(btn.label);
            if (btn.emoji) b.setEmoji(btn.emoji);
            if (btn.url) b.setStyle(ButtonStyle.Link).setURL(btn.url);
            buttonRow.addComponents(b);
          }
          components.push(buttonRow);
        }

        const payload: { embeds: EmbedBuilder[]; components?: any[] } = { embeds: [embed] };
        if (components.length > 0) payload.components = components;

        try {
          await channel.send(payload);
          sentCount++;
        } catch (e) {
          console.error(`Erro ao enviar template ${t.key}:`, e);
        }
      }

      await interaction.editReply({
        content: `🎉 Concluído! **${sentCount}** templates foram enviados/atualizados em seus respectivos canais.`,
      });
      return;
    }
  },
};
