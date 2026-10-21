import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  InteractionContextType,
  TextChannel,
  MessageFlags,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  VoiceChannel,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

import { formatTicketChannelName } from '../events.js';

export function buildTicketControlEmbed(
  username: string,
  reason: string,
  category: string,
  color: `#${string}`,
  claimedByTag?: string,
  hasVoiceCall = false,
  email?: string,
  product?: string,
): { embed: EmbedBuilder; row: ActionRowBuilder<ButtonBuilder>; row2: ActionRowBuilder<ButtonBuilder> } {
  let detailsText = `**Categoria:** ${category}\n`;
  if (email) detailsText += `**E-mail da Compra:** \`${email}\`\n`;
  if (product) detailsText += `**Produto Comprado:** \`${product}\`\n`;
  detailsText += `**Motivo Informado:** ${reason}\n`;
  detailsText += `**Status:** ${claimedByTag ? `Assumido por **${claimedByTag}**` : '⏳ Aguardando Atendimento'}\n`;
  detailsText += `**Call de Voz:** ${hasVoiceCall ? '✅ Criada' : '❌ Não criada'}\n\n`;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`🎫 Venoy | Ticket — ${username}`)
    .setDescription(
      `Olá **${username}**! Seu ticket foi criado com sucesso.\n\n` +
        detailsText +
        `Utilize os botões interativos abaixo para gerenciar este ticket:`,
    )
    .setFooter({ text: 'Venoy Ticket System 2.0' })
    .setTimestamp();

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_claim')
      .setLabel(claimedByTag ? `Assumido por ${claimedByTag.split('#')[0]}` : '🙋‍♂️ Assumir')
      .setStyle(claimedByTag ? ButtonStyle.Success : ButtonStyle.Primary)
      .setDisabled(Boolean(claimedByTag)),
    new ButtonBuilder()
      .setCustomId('ticket_create_call')
      .setLabel(hasVoiceCall ? '🔊 Call Ativa' : '🔊 Criar Call do Ticket')
      .setStyle(hasVoiceCall ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket_add_member')
      .setLabel('➕ Add Membro')
      .setStyle(ButtonStyle.Secondary),
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_remove_member')
      .setLabel('➖ Remover Membro')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket_greeting')
      .setLabel('👋 Saudação')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket_close')
      .setLabel('🔒 Fechar Ticket')
      .setStyle(ButtonStyle.Danger),
  );

  return { embed, row, row2 };
}

export const ticket: BotCommand = {
  key: 'ticket',
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Gerenciamento do sistema revolucionário de tickets')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((subcommand) =>
      subcommand
        .setName('abrir')
        .setDescription('Abre um novo ticket de suporte')
        .addStringOption((option) =>
          option.setName('motivo').setDescription('Motivo do contato (opcional)'),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('painel')
        .setDescription('Envia o painel fixo de abertura de ticket em um canal')
        .addChannelOption((option) =>
          option
            .setName('canal')
            .setDescription('Canal onde o painel será enviado')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('titulo').setDescription('Título do painel (opcional)'),
        )
        .addStringOption((option) =>
          option.setName('descricao').setDescription('Descrição do painel (opcional)'),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('fechar')
        .setDescription('Fecha o ticket atual e deleta os canais associados'),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('add')
        .setDescription('Adiciona um membro a este ticket')
        .addUserOption((option) =>
          option.setName('membro').setDescription('Membro a adicionar').setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('remove')
        .setDescription('Remove um membro deste ticket')
        .addUserOption((option) =>
          option.setName('membro').setDescription('Membro a remover').setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName('call')
        .setDescription('Cria um canal de voz privado exclusivo para o ticket atual'),
    ),

  async execute(interaction, context) {
    const { guild, user, channel } = interaction;
    if (!guild) return;

    const guildSettings = context.store.get(guild.id);
    const ticketSettings = guildSettings.ticket;
    const defaultColor = guildSettings.defaultEmbedColor;

    const subcommand = interaction.options.getSubcommand();

    // ─── Subcomando: ABRIR ───
    if (subcommand === 'abrir') {
      if (!ticketSettings.enabled) {
        await interaction.reply({
          content: '❌ O sistema de tickets está desativado neste servidor.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const openTicket = context.ticketStore.findOpenByUser(guild.id, user.id);
      if (openTicket) {
        await interaction.reply({
          content: '⚠️ Você já possui um ticket aberto no servidor.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const motivoOption = interaction.options.getString('motivo');
      if (!motivoOption) {
        // Exibir Modal com os 3 campos
        const modal = new ModalBuilder()
          .setCustomId('ticket_modal_submit:Suporte Geral')
          .setTitle('🎫 Venoy | Formulário de Atendimento');

        const emailInput = new TextInputBuilder()
          .setCustomId('ticket_email_input')
          .setLabel('E-mail usado na compra (se aplicável):')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('seuemail@exemplo.com')
          .setRequired(false)
          .setMaxLength(100);

        const productInput = new TextInputBuilder()
          .setCustomId('ticket_product_input')
          .setLabel('Produto comprado (se aplicável):')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: VIP Ouro, Script Bot, Chave Key...')
          .setRequired(false)
          .setMaxLength(100);

        const reasonInput = new TextInputBuilder()
          .setCustomId('ticket_reason_input')
          .setLabel('Descreva o motivo do seu contato:')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Descreva em detalhes o que aconteceu...')
          .setRequired(true)
          .setMaxLength(1000);

        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(emailInput),
          new ActionRowBuilder<TextInputBuilder>().addComponents(productInput),
          new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput),
        );

        await interaction.showModal(modal);
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const categoryId = ticketSettings.categoryId;
      const supportRoleId = ticketSettings.supportRoleId;

      const permissionOverwrites: any[] = [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
        {
          id: interaction.client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageChannels,
          ],
        },
      ];

      if (supportRoleId) {
        permissionOverwrites.push({
          id: supportRoleId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
        });
      }

      const ticketNum = await context.ticketStore.getNextTicketNumber(guild.id);
      const channelName = formatTicketChannelName(ticketNum, user.username, motivoOption);

      const ticketChannel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: categoryId || null,
        permissionOverwrites,
      });

      await context.ticketStore.createTicket(
        guild.id,
        ticketChannel.id,
        user.id,
        user.tag,
        motivoOption,
      );

      const { embed, row, row2 } = buildTicketControlEmbed(user.username, motivoOption, 'Suporte Geral', defaultColor);
      await ticketChannel.send({ content: `${user}`, embeds: [embed], components: [row, row2] });

      await interaction.editReply({ content: `✅ Seu ticket foi criado em ${ticketChannel}.` });
      return;
    }

    // ─── Subcomando: PAINEL ───
    if (subcommand === 'painel') {
      const guildMember = await guild.members.fetch(user.id).catch(() => null);
      if (!guildMember?.permissions.has(PermissionFlagsBits.ManageGuild) && !guildMember?.permissions.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
          content: '❌ Você precisa de permissão de Gerenciar Servidor para criar o painel.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const channelOption = interaction.options.getChannel('canal', true);
      const targetChannel = await guild.channels.fetch(channelOption.id).catch(() => null);

      if (!targetChannel || !targetChannel.isTextBased() || !('send' in targetChannel)) {
        await interaction.editReply({ content: '❌ Canal de destino inválido.' });
        return;
      }

      const customTitle = interaction.options.getString('titulo') ?? '🎫 Venoy | Central de Atendimento & Suporte';
      const customDesc =
        interaction.options.getString('descricao') ??
        'Precisa de ajuda ou suporte da nossa equipe?\n' +
          'Selecione uma opção abaixo ou clique no botão para abrir um ticket exclusivo!';

      const guildIcon = guild.iconURL();
      const panelEmbed = new EmbedBuilder()
        .setColor(defaultColor)
        .setTitle(customTitle)
        .setDescription(customDesc)
        .setFooter(guildIcon ? { text: guild.name, iconURL: guildIcon } : { text: guild.name })
        .setTimestamp();

      if (ticketSettings.type === 'dropdown') {
        const rawOptions = ticketSettings.dropdownOptions?.length
          ? ticketSettings.dropdownOptions
          : [
              { label: '❓ Suporte Geral', value: 'Suporte Geral', description: 'Dúvidas e ajuda geral no servidor' },
              { label: '🛒 Compras & Vendas', value: 'Compras & Vendas', description: 'Dúvidas sobre produtos, VIP e pagamentos' },
              { label: '🐛 Bug ou Erro', value: 'Bug ou Erro', description: 'Reportar falhas técnicas ou bugs' },
              { label: '💼 Outros Assuntos', value: 'Outros Assuntos', description: 'Assuntos não listados' },
            ];

        const selectOptions = rawOptions.map((opt) => ({
          label: opt.label,
          value: opt.value,
          description: opt.description,
          ...(opt.emoji ? { emoji: opt.emoji } : {}),
        }));

        const selectMenu = new StringSelectMenuBuilder()
          .setCustomId('ticket_select_category_trigger')
          .setPlaceholder('📂 Escolha a categoria do seu ticket...')
          .addOptions(selectOptions);

        const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu);
        await targetChannel.send({ embeds: [panelEmbed], components: [selectRow] });
      } else {
        const panelRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId('ticket_open_panel_trigger')
            .setLabel('📩 Abrir Ticket')
            .setStyle(ButtonStyle.Success),
        );
        await targetChannel.send({ embeds: [panelEmbed], components: [panelRow] });
      }

      await interaction.editReply({ content: `✅ Painel de tickets enviado com sucesso em ${targetChannel}.` });
      return;
    }

    // ─── Subcomando: CALL (Criar Call do Ticket) ───
    if (subcommand === 'call') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const activeTicket = context.ticketStore.findByChannel(interaction.channelId);
      if (!activeTicket) {
        await interaction.editReply({ content: '❌ Este canal não é um ticket ativo.' });
        return;
      }

      if (activeTicket.voiceChannelId) {
        const existingVoice = await guild.channels.fetch(activeTicket.voiceChannelId).catch(() => null);
        if (existingVoice) {
          await interaction.editReply({ content: `🔊 A call deste ticket já existe em ${existingVoice}.` });
          return;
        }
      }

      const permissionOverwrites: any[] = [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: activeTicket.userId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        },
        {
          id: interaction.client.user!.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels],
        },
      ];

      if (ticketSettings.supportRoleId) {
        permissionOverwrites.push({
          id: ticketSettings.supportRoleId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        });
      }

      const voiceChannel = await guild.channels.create({
        name: `🔊-${activeTicket.username}`,
        type: ChannelType.GuildVoice,
        parent: channel && 'parentId' in channel ? (channel.parentId as string) : ticketSettings.categoryId || null,
        permissionOverwrites,
      });

      await context.ticketStore.setVoiceChannel(activeTicket.id, voiceChannel.id);

      await interaction.editReply({ content: `🔊 Call privada do ticket criada com sucesso em ${voiceChannel}!` });
      if (channel && 'send' in channel) {
        await channel.send({ content: `🔊 **Call do Ticket criada!** Entre no canal de voz: ${voiceChannel}` });
      }
      return;
    }

    // ─── Subcomando: ADD (Adicionar Membro) ───
    if (subcommand === 'add') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const activeTicket = context.ticketStore.findByChannel(interaction.channelId);
      if (!activeTicket) {
        await interaction.editReply({ content: '❌ Este canal não é um ticket ativo.' });
        return;
      }

      const targetMember = interaction.options.getUser('membro', true);
      const textCh = channel as TextChannel;

      await textCh.permissionOverwrites.edit(targetMember.id, {
        ViewChannel: true,
        SendMessages: true,
      });

      if (activeTicket.voiceChannelId) {
        const voiceCh = await guild.channels.fetch(activeTicket.voiceChannelId).catch(() => null);
        if (voiceCh && 'permissionOverwrites' in voiceCh) {
          await (voiceCh as VoiceChannel).permissionOverwrites.edit(targetMember.id, {
            ViewChannel: true,
            Connect: true,
            Speak: true,
          });
        }
      }

      await interaction.editReply({ content: `✅ Membro ${targetMember} adicionado ao ticket!` });
      await textCh.send({ content: `➕ ${user} adicionou ${targetMember} a este ticket.` });
      return;
    }

    // ─── Subcomando: REMOVE (Remover Membro) ───
    if (subcommand === 'remove') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const activeTicket = context.ticketStore.findByChannel(interaction.channelId);
      if (!activeTicket) {
        await interaction.editReply({ content: '❌ Este canal não é um ticket ativo.' });
        return;
      }

      const targetMember = interaction.options.getUser('membro', true);
      const textCh = channel as TextChannel;

      await textCh.permissionOverwrites.delete(targetMember.id);

      if (activeTicket.voiceChannelId) {
        const voiceCh = await guild.channels.fetch(activeTicket.voiceChannelId).catch(() => null);
        if (voiceCh && 'permissionOverwrites' in voiceCh) {
          await (voiceCh as VoiceChannel).permissionOverwrites.delete(targetMember.id);
        }
      }

      await interaction.editReply({ content: `✅ Membro ${targetMember} removido do ticket.` });
      await textCh.send({ content: `➖ ${user} removeu ${targetMember} deste ticket.` });
      return;
    }

    // ─── Subcomando: FECHAR ───
    if (subcommand === 'fechar') {
      const activeTicket = context.ticketStore.findByChannel(interaction.channelId);
      if (!activeTicket) {
        await interaction.reply({ content: '❌ Este canal não é um ticket ativo.', flags: MessageFlags.Ephemeral });
        return;
      }

      await interaction.reply({ content: '🔒 Fechando ticket e removendo canais em 5 segundos...' });

      setTimeout(async () => {
        if (activeTicket.voiceChannelId) {
          const voiceCh = await guild.channels.fetch(activeTicket.voiceChannelId).catch(() => null);
          if (voiceCh && 'delete' in voiceCh) await voiceCh.delete().catch(() => undefined);
        }
        if (channel && 'delete' in channel) await (channel as TextChannel).delete().catch(() => undefined);
      }, 5000);
    }
  },
};
