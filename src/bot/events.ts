import { roxyEmbedColor } from '../lib/brand.js';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  DiscordAPIError,
  EmbedBuilder,
  Events,
  MessageFlags,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  TextChannel,
  VoiceChannel,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import type { Interaction } from 'discord.js';
import { joinVoiceChannel } from '@discordjs/voice';
import type { ConfigStore } from '../config/store.js';
import type { ProductStore } from '../config/product-store.js';
import type { TicketStore } from '../config/ticket-store.js';
import type { KeyStore } from '../config/key-store.js';
import type { EconomyStore } from '../config/economy-store.js';
import type { GiftStore } from '../config/gift-store.js';
import type { LevelStore } from '../config/level-store.js';
import type { VerificationStore } from '../config/verification-store.js';
import { logger } from '../lib/logger.js';
import { commands } from './commands/index.js';
import { handlePrivateInteraction, handlePrivateMessage } from './private-assistant.js';
import { handleRobloxCard } from './roblox-card.js';
import { handleCommandSearch, handleHelpMenu } from './commands/help.js';
import { handleRanking } from './commands/top.js';
import { handleDuel } from './commands/play.js';
import { voiceRooms } from './voice-rooms.js';
import { syncXpRole } from './xp-roles.js';
import { buildTicketControlEmbed } from './commands/ticket.js';
import type { CommandContext } from '../types.js';

const AUTO_VOICE_CHANNEL_ID = '1523488492511035565';
const inviteRegex = /(https?:\/\/)?(www\.)?(discord\.(gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite)\/[a-zA-Z0-9]+/i;

function getCategoryEmojiAndSlug(categoryOrReason: string): { emoji: string; slug: string } {
  const text = categoryOrReason.toLowerCase();
  if (text.includes('compra') || text.includes('venda') || text.includes('pagamento') || text.includes('pix') || text.includes('vip') || text.includes('prod')) {
    return { emoji: '🛒', slug: 'compras' };
  }
  if (text.includes('bug') || text.includes('erro') || text.includes('falha') || text.includes('problema')) {
    return { emoji: '🐛', slug: 'bug' };
  }
  if (text.includes('suporte') || text.includes('ajuda') || text.includes('duvida') || text.includes('geral')) {
    return { emoji: '❓', slug: 'suporte' };
  }
  if (text.includes('outro') || text.includes('parceria') || text.includes('assunto')) {
    return { emoji: '💼', slug: 'outros' };
  }

  const emojiMatch = categoryOrReason.match(/\p{Extended_Pictographic}/u);
  const emoji = emojiMatch ? emojiMatch[0] : '🎫';
  const cleanSlug = categoryOrReason
    .replace(/[^\w\s-]/gi, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, 12) || 'ticket';

  return { emoji, slug: cleanSlug };
}

export function formatTicketChannelName(ticketNumber: number, username: string, categoryOrReason: string): string {
  const numStr = String(ticketNumber).padStart(4, '0');
  const cleanUsername = username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'user';
  const { emoji, slug } = getCategoryEmojiAndSlug(categoryOrReason);

  return `${emoji}・${numStr}-${cleanUsername}-${slug}`;
}

async function sendLog(
  client: Client,
  store: ConfigStore,
  guildId: string,
  embed: EmbedBuilder,
): Promise<void> {
  const settings = store.get(guildId);
  if (!settings.logs.enabled || !settings.logs.channelId) return;

  const channel = await client.channels.fetch(settings.logs.channelId).catch(() => null);
  if (!channel?.isTextBased() || !('send' in channel)) return;
  await channel.send({ embeds: [embed] }).catch((error) => {
    logger.warn('Não foi possível enviar um log.', error);
  });
}

function generateAiTicketReply(reason: string, username: string): EmbedBuilder {
  const r = reason.toLowerCase();
  let aiContent = '';

  if (r.includes('compra') || r.includes('pix') || r.includes('produto') || r.includes('vip') || r.includes('pagar')) {
    aiContent =
      `Olá **${username}**! Sou a **IA Atendente Roxy**.\n\n` +
      `Detectei que o motivo do seu ticket envolve **compras ou pagamentos**.\n` +
      `• Para realizar compras via PIX com entrega automática, você pode usar nosso painel de loja ou comando.\n` +
      `• Caso tenha efetuado o pagamento, por favor envie o comprovante PIX ou o ID do seu pedido nesta conversa.\n\n` +
      `Um operador da nossa equipe revisará e confirmará seu pedido em breve!`;
  } else if (r.includes('bug') || r.includes('erro') || r.includes('falha') || r.includes('problema')) {
    aiContent =
      `Olá **${username}**! Sou a **IA Atendente Roxy**.\n\n` +
      `Entendi que você está reportando um **bug ou falha**.\n` +
      `• Por favor, descreva em detalhes como o erro acontece e se possível envie prints da tela ou logs.\n` +
      `• Nossa equipe técnica receberá a notificação e investigará o caso em breve!`;
  } else if (r.includes('cargo') || r.includes('role') || r.includes('permissao') || r.includes('admin')) {
    aiContent =
      `Olá **${username}**! Sou a **IA Atendente Roxy**.\n\n` +
      `Notei que seu assunto é sobre **cargos ou permissões**.\n` +
      `• Caso tenha resgatado uma KEY de cargo, utilize o comando \`/resgatarkey\` para ativar seu cargo instantaneamente.\n` +
      `• Caso precise de autorização manual, aguarde um administrador assumir seu ticket!`;
  } else {
    aiContent =
      `Olá **${username}**! Sou a **IA Atendente Roxy**.\n\n` +
      `Recebi o motivo do seu contato: *"${reason}"*.\n` +
      `• Já registrei sua solicitação na fila de atendimento da equipe de suporte.\n` +
      `• Enquanto aguarda, sinta-se à vontade para fornecer mais detalhes ou imagens sobre sua dúvida.`;
  }

  return new EmbedBuilder()
    .setColor(roxyEmbedColor)
    .setTitle('🤖 Atendimento Automático IA Roxy')
    .setDescription(aiContent)
    .setFooter({ text: 'Assistente Virtual Intuitiva • Se resolvido, use o botão de Fechar' })
    .setTimestamp();
}

export function registerEvents(
  client: Client,
  store: ConfigStore,
  productStore: ProductStore,
  ticketStore: TicketStore,
  keyStore: KeyStore,
  economyStore: EconomyStore,
  giftStore: GiftStore,
  levelStore: LevelStore,
  verificationStore: VerificationStore,
): void {
  const commandMap = new Map(commands.map((command) => [command.data.name, command]));
  const ctx: CommandContext = { client, store, productStore, ticketStore, keyStore, economyStore, giftStore, levelStore, verificationStore };

  // ⚡ 1. Client Ready & Conexão Automática de Voz
  client.once(Events.ClientReady, async (readyClient) => {
    void voiceRooms.sync(readyClient).catch((error) => logger.error('Não foi possível restaurar as calls temporárias.', error));
    logger.info(`Bot conectado como ${readyClient.user.tag}.`, {
      guilds: readyClient.guilds.cache.size,
    });

    try {
      const channel = await readyClient.channels.fetch(AUTO_VOICE_CHANNEL_ID).catch(() => null);
      if (channel && channel.isVoiceBased()) {
        joinVoiceChannel({
          channelId: channel.id,
          guildId: channel.guild.id,
          adapterCreator: channel.guild.voiceAdapterCreator,
          selfDeaf: true,
          selfMute: false,
        });
        logger.info(`Roxy conectada automaticamente ao canal de voz ${channel.name} (${AUTO_VOICE_CHANNEL_ID}).`);
      } else {
        logger.warn(`Canal de voz automático ${AUTO_VOICE_CHANNEL_ID} não encontrado ou inacessível.`);
      }
    } catch (error) {
      logger.error('Erro ao conectar ao canal de voz automático:', error);
    }
  });

  // 💬 2. Message Listener (Anti-Invite + Sistema de Leveling XP)
  client.on(Events.VoiceStateUpdate, (previous, current) => {
    void voiceRooms.voiceChanged(previous, current).catch((error) => logger.warn('Não foi possível acompanhar a call temporária.', error));
  });
  client.on(Events.GuildMemberAdd, (member) => {
    void syncXpRole(member, store, levelStore).catch((error) => logger.warn('Falha ao atribuir cargo inicial de XP.', error));
  });
  client.on(Events.ChannelDelete, (channel) => {
    if (channel.type === ChannelType.GuildVoice) {
      void voiceRooms.forget(channel.id).catch((error) => logger.warn('Não foi possível atualizar as calls temporárias.', error));
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot) return;
    if (!message.guild) {
      await handlePrivateMessage(message).catch((error) => logger.warn('Falha ao responder na DM.', error));
      return;
    }

    const settings = store.get(message.guild.id);

    // Anti-Invite
    if (settings.antiInvite && inviteRegex.test(message.content)) {
      const member = await message.guild.members.fetch(message.author.id).catch(() => null);
      if (!member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
        await message.delete().catch(() => undefined);
        const warningMsg = await message.channel
          .send({ content: `⚠️ ${message.author}, convites de outros servidores não são permitidos aqui!` })
          .catch(() => null);

        if (warningMsg) {
          setTimeout(() => warningMsg.delete().catch(() => undefined), 5000);
        }
        return;
      }
    }

    // Leveling System XP Gain
    if (settings.levelSystem?.enabled !== false) {
      const userLevel = levelStore.get(message.guild.id, message.author.id);
      const now = Date.now();

      // Cooldown de 60s para ganhar XP por mensagem
      if (now - userLevel.lastXpGain >= 60_000) {
        const xpAmount = Math.floor(Math.random() * 11) + 15; // 15-25 XP
        const { leveledUp, newLevel } = await levelStore.addXp(
          message.guild.id,
          message.author.id,
          xpAmount,
        );
        if (settings.xpRoles.enabled && message.member) {
          void syncXpRole(message.member, store, levelStore).catch((error) => logger.warn('Falha ao atualizar cargo de XP.', error));
        }

        if (leveledUp) {
          const rawMsg =
            settings.levelSystem.levelUpMessage ||
            '🎉 Parabéns {user}! Você subiu para o **Nível {level}**! 🚀';
          const msg = rawMsg
            .replaceAll('{user}', `${message.author}`)
            .replaceAll('{level}', `${newLevel}`);

          const levelEmbed = new EmbedBuilder()
            .setColor(settings.defaultEmbedColor || roxyEmbedColor)
            .setTitle('🎉 Venoy | Level UP')
            .setDescription(msg)
            .setThumbnail(message.author.displayAvatarURL({ size: 128 }))
            .setFooter({ text: 'Venoy System • Nivelamento & Experiência' })
            .setTimestamp();

          if (settings.levelSystem.announceChannelId) {
            const announceChannel = await message.guild.channels
              .fetch(settings.levelSystem.announceChannelId)
              .catch(() => null);

            if (announceChannel?.isTextBased() && 'send' in announceChannel) {
              await announceChannel.send({ content: `${message.author}`, embeds: [levelEmbed] }).catch(() => undefined);
            } else {
              await message.channel.send({ content: `${message.author}`, embeds: [levelEmbed] }).catch(() => undefined);
            }
          } else {
            await message.channel.send({ content: `${message.author}`, embeds: [levelEmbed] }).catch(() => undefined);
          }
        }
      }
    }
  });

  // 🎯 3. Interaction Listener
  async function handleInteraction(interaction: Interaction): Promise<void> {
    if (await handleCommandSearch(interaction, store) || await handleRobloxCard(interaction) || await handleHelpMenu(interaction, store) || await handleRanking(interaction, ctx)
      || await handleDuel(interaction, ctx)) return;
    if (await handlePrivateInteraction(interaction)) return;
    // ─── Modal Submission Handler ───
    if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('ticket_modal_submit:')) {
        const { guild, user } = interaction;
        if (!guild) return;

        const category = interaction.customId.replace('ticket_modal_submit:', '') || 'Suporte Geral';
        const email = interaction.fields.getTextInputValue('ticket_email_input') || '';
        const product = interaction.fields.getTextInputValue('ticket_product_input') || '';
        const reason = interaction.fields.getTextInputValue('ticket_reason_input') || 'Sem motivo especificado';

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const settings = store.get(guild.id);
        const categoryId = settings.ticket.categoryId;
        const supportRoleId = settings.ticket.supportRoleId;

        const permissionOverwrites: any[] = [
          { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          {
            id: client.user!.id,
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

        const ticketNum = await ticketStore.getNextTicketNumber(guild.id);
        const channelName = formatTicketChannelName(ticketNum, user.username, category || reason);

        const ticketChannel = await guild.channels.create({
          name: channelName,
          type: ChannelType.GuildText,
          parent: categoryId || null,
          permissionOverwrites,
        });

        await ticketStore.createTicket(
          guild.id,
          ticketChannel.id,
          user.id,
          user.tag,
          reason,
        );

        const { embed, row, row2 } = buildTicketControlEmbed(
          user.username,
          reason,
          category,
          settings.defaultEmbedColor,
          undefined,
          false,
          email,
          product,
        );

        await ticketChannel.send({ content: `${user}`, embeds: [embed], components: [row, row2] });

        // Checagem de Horário de Atendimento
        if (settings.ticket.scheduleEnabled) {
          const nowHour = new Date().getHours();
          const start = settings.ticket.startHour ?? 8;
          const end = settings.ticket.endHour ?? 22;

          if (nowHour < start || nowHour >= end) {
            const scheduleEmbed = new EmbedBuilder()
              .setColor(roxyEmbedColor)
              .setTitle('⏰ Horário de Atendimento')
              .setDescription(
                settings.ticket.outOfHoursMessage ||
                  `⚠️ Nosso horário de atendimento é das **${start}:00 às ${end}:00**. Sua mensagem foi registrada e responderemos assim que a equipe estiver online!`,
              )
              .setTimestamp();

            await ticketChannel.send({ embeds: [scheduleEmbed] });
          }
        }

        // Enviar Resposta IA se ativado
        if (settings.ticket.aiEnabled !== false) {
          const aiEmbed = generateAiTicketReply(reason, user.username);
          await ticketChannel.send({ embeds: [aiEmbed] });
        }

        await interaction.editReply({ content: `✅ Seu ticket foi criado com sucesso em ${ticketChannel}.` });
        return;
      }

      // Avaliação enviada via Modal no DM
      if (interaction.customId.startsWith('rate_modal_submit:')) {
        const parts = interaction.customId.replace('rate_modal_submit:', '').split(':');
        const targetGuildId = parts[0] ?? '';
        const starsNum = Number.parseInt(parts[1] ?? '5', 10);
        const comment = interaction.fields.getTextInputValue('rate_comment_input') || 'Sem comentário adicional';

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const targetGuild = await client.guilds.fetch(targetGuildId).catch(() => null);
        if (targetGuild) {
          const guildSettings = store.get(targetGuild.id);
          const feedbackChannelId = guildSettings.ticket.feedbackChannelId;

          if (feedbackChannelId) {
            const feedbackChannel = await targetGuild.channels.fetch(feedbackChannelId).catch(() => null);
            if (feedbackChannel?.isTextBased() && 'send' in feedbackChannel) {
              const starsStr = '⭐'.repeat(Math.max(1, Math.min(5, starsNum)));

              const feedbackEmbed = new EmbedBuilder()
                .setColor(roxyEmbedColor)
                .setTitle(`⭐ Nova Avaliação de Atendimento — ${starsStr}`)
                .setDescription(
                  `**Cliente:** ${interaction.user} (\`${interaction.user.tag}\`)\n` +
                    `**Nota:** ${starsStr} (**${starsNum}/5**)\n\n` +
                    `**Comentário:**\n* "${comment}" *`,
                )
                .setThumbnail(interaction.user.displayAvatarURL({ size: 128 }))
                .setFooter({ text: `Avaliação do Servidor ${targetGuild.name}` })
                .setTimestamp();

              await feedbackChannel.send({ embeds: [feedbackEmbed] }).catch(() => undefined);
            }
          }
        }

        await interaction.editReply({ content: '✅ Muito obrigado pela sua avaliação! Seu feedback foi registrado com sucesso.' });
        return;
      }
    }

    // ─── Button & Select Menu Interactions ───
    if (interaction.isButton() || interaction.isStringSelectMenu() || interaction.isUserSelectMenu()) {
      const { customId, guildId, channel, user, guild } = interaction;
      if (!guildId || !guild) return;

      const settings = store.get(guildId);
      const defaultColor = settings.defaultEmbedColor;

      // Enquete Votes
      if (customId.startsWith('poll_vote_')) {
        const optionNum = customId.replace('poll_vote_', '');
        await interaction.reply({
          content: `✅ Seu voto na **Opção ${optionNum}** foi registrado com sucesso!`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // 🛒 Produto no Painel da Loja
      if (customId === 'store_select_product' && interaction.isStringSelectMenu()) {
        const selectedValue = interaction.values[0] ?? '';
        const productId = selectedValue.replace('buy_prod_', '');
        const product = productStore.getProduct(productId);

        if (!product || !product.active || product.stock === 0) {
          await interaction.reply({
            content: '❌ Produto indisponível ou esgotado.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const otherProducts = productStore
          .listProducts(guildId, true)
          .filter((p) => p.id !== product.id)
          .slice(0, 3);

        const suggestionText = otherProducts.length
          ? '\n\n💡 **Outros Produtos em Destaque:**\n' +
            otherProducts.map((p) => `• **${p.name}** — R$ ${p.price.toFixed(2)}`).join('\n')
          : '';

        const cartEmbed = new EmbedBuilder()
          .setColor(defaultColor)
          .setTitle(`🛒 Carrinho de Compras — ${product.name}`)
          .setDescription(
            `Você selecionou: **${product.name}**\n\n` +
              `**Descrição:** ${product.description || 'Sem descrição'}\n` +
              `**Valor:** R$ ${product.price.toFixed(2)}\n` +
              `**Estoque:** ${product.stock < 0 ? 'Ilimitado' : product.stock}` +
              suggestionText +
              `\n\nClique no botão abaixo para gerar o **Pagamento via PIX**!`,
          )
          .setFooter({ text: 'Checkout do Servidor' })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`store_pay_pix_${product.id}`)
            .setLabel(`📱 Pagar R$ ${product.price.toFixed(2)} via PIX`)
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId('store_cart_cancel')
            .setLabel('❌ Cancelar')
            .setStyle(ButtonStyle.Secondary),
        );

        await interaction.editReply({ embeds: [cartEmbed], components: [row] });
        return;
      }

      // 📱 Checkout PIX
      if (customId.startsWith('store_pay_pix_')) {
        const productId = customId.replace('store_pay_pix_', '');
        const product = productStore.getProduct(productId);

        if (!product || !product.active || product.stock === 0) {
          await interaction.reply({
            content: '❌ Produto indisponível ou esgotado.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const order = await productStore.createOrder(guildId, {
          productId: product.id,
          productName: product.name,
          buyerName: user.username,
          buyerContact: user.tag,
          couponCode: '',
          originalPrice: product.price,
          finalPrice: product.price,
          status: 'pending',
          content: product.content || '',
        });

        const pixKey = settings.pixKey || 'CHAVE-PIX-NAO-CONFIGURADA';
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(pixKey)}`;

        const checkoutEmbed = new EmbedBuilder()
          .setColor(roxyEmbedColor)
          .setTitle(`📱 Pedido #${order.id.slice(0, 8).toUpperCase()} — Pagamento PIX`)
          .setDescription(
            `**Produto:** ${product.name}\n` +
              `**Valor a Pagar:** **R$ ${product.price.toFixed(2)}**\n` +
              `**Status:** ⏳ Aguardando Pagamento\n\n` +
              `**1. Escaneie o QR Code abaixo no app do seu banco:**\n\n` +
              `**2. Ou utilize o PIX Copia e Cola:**\n` +
              `\`\`\`\n${pixKey}\n\`\`\`\n` +
              `*Após o pagamento, avise a equipe para liberação instantânea.*`,
          )
          .setImage(qrCodeUrl)
          .setFooter({ text: 'Guarde o número do seu pedido!' })
          .setTimestamp();

        await interaction.editReply({ embeds: [checkoutEmbed] });
        return;
      }

      // 📩 Abrir Ticket Trigger (Exibir Modal com 3 Campos)
      if (customId === 'ticket_open_panel_trigger' || customId === 'ticket_select_category_trigger') {
        if (!settings.ticket.enabled) {
          await interaction.reply({
            content: '❌ O sistema de tickets está desativado.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        const openTicket = ticketStore.findOpenByUser(guildId, user.id);
        if (openTicket) {
          await interaction.reply({
            content: '⚠️ Você já possui um ticket aberto neste servidor.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        const selectedCategory = interaction.isStringSelectMenu()
          ? interaction.values[0] ?? 'Suporte Geral'
          : 'Suporte Geral';

        const modal = new ModalBuilder()
          .setCustomId(`ticket_modal_submit:${selectedCategory}`)
          .setTitle(`🎫 Venoy | Atendimento (${selectedCategory.slice(0, 15)})`);

        const emailInput = new TextInputBuilder()
          .setCustomId('ticket_email_input')
          .setLabel('E-mail usado na compra (opcional):')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('seuemail@exemplo.com')
          .setRequired(false)
          .setMaxLength(100);

        const productInput = new TextInputBuilder()
          .setCustomId('ticket_product_input')
          .setLabel('Produto que comprou (opcional):')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: VIP Ouro, Script Bot, Chave Key...')
          .setRequired(false)
          .setMaxLength(100);

        const reasonInput = new TextInputBuilder()
          .setCustomId('ticket_reason_input')
          .setLabel('Descreva o motivo do seu ticket:')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Descreva em detalhes o que você precisa...')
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

      // ⭐ Clique nas Estrelas no DM
      if (customId.startsWith('rate_stars:')) {
        const parts = customId.replace('rate_stars:', '').split(':');
        const targetGuildId = parts[0] ?? '';
        const starsNum = parts[1] ?? '5';

        const modal = new ModalBuilder()
          .setCustomId(`rate_modal_submit:${targetGuildId}:${starsNum}`)
          .setTitle(`⭐ Avaliação de ${starsNum} Estrelas`);

        const commentInput = new TextInputBuilder()
          .setCustomId('rate_comment_input')
          .setLabel('Deixe uma mensagem para a equipe (opcional):')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Escreva aqui seu feedback sobre o atendimento recebido...')
          .setRequired(false)
          .setMaxLength(1000);

        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(commentInput));
        await interaction.showModal(modal);
        return;
      }

      // Controles Internos do Ticket
      const ticket = ticketStore.findByChannel(interaction.channelId);
      if (!ticket) {
        if (['ticket_claim', 'ticket_create_call', 'ticket_add_member', 'ticket_remove_member', 'ticket_greeting', 'ticket_close'].includes(customId)) {
          await interaction.reply({
            content: 'Este canal não é um ticket ativo.',
            flags: MessageFlags.Ephemeral,
          });
        }
        return;
      }

      // 🙋‍♂️ Assumir Ticket
      if (customId === 'ticket_claim') {
        const supportRoleId = settings.ticket.supportRoleId;
        const member = await guild.members.fetch(user.id).catch(() => null);

        if (supportRoleId && (!member || !member.roles.cache.has(supportRoleId))) {
          await interaction.reply({
            content: '❌ Você precisa do cargo de suporte para assumir este ticket.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        await ticketStore.claimTicket(ticket.id, user.id, user.tag);

        const { embed, row, row2 } = buildTicketControlEmbed(
          ticket.username.split('#')[0] ?? ticket.username,
          ticket.reason || 'Sem motivo',
          'Atendimento',
          defaultColor,
          user.tag,
          Boolean(ticket.voiceChannelId),
        );

        if (interaction.isButton() && interaction.message) {
          await interaction.message.edit({ embeds: [embed], components: [row, row2] }).catch(() => undefined);
        }

        await interaction.reply({
          content: `🙋‍♂️ **${user.username}** assumiu o atendimento deste ticket.`,
        });
        return;
      }

      // 🔊 Criar Call do Ticket
      if (customId === 'ticket_create_call') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        if (ticket.voiceChannelId) {
          const existingVoice = await guild.channels.fetch(ticket.voiceChannelId).catch(() => null);
          if (existingVoice) {
            await interaction.editReply({ content: `🔊 A call de voz deste ticket já foi criada em ${existingVoice}.` });
            return;
          }
        }

        const permissionOverwrites: any[] = [
          { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: ticket.userId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
          },
          {
            id: client.user!.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels],
          },
        ];

        if (settings.ticket.supportRoleId) {
          permissionOverwrites.push({
            id: settings.ticket.supportRoleId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
          });
        }

        const voiceChannel = await guild.channels.create({
          name: `🔊-${ticket.username}`,
          type: ChannelType.GuildVoice,
          parent: channel && 'parentId' in channel ? (channel.parentId as string) : settings.ticket.categoryId || null,
          permissionOverwrites,
        });

        await ticketStore.setVoiceChannel(ticket.id, voiceChannel.id);

        await interaction.editReply({ content: `🔊 Call privada do ticket criada com sucesso em ${voiceChannel}!` });
        if (channel && 'send' in channel) {
          await (channel as TextChannel).send({ content: `🔊 **Call do Ticket criada!** Entre no canal de voz: ${voiceChannel}` });
        }
        return;
      }

      // ➕ Adicionar Membro Menu
      if (customId === 'ticket_add_member') {
        const selectUser = new UserSelectMenuBuilder()
          .setCustomId('ticket_select_add_user')
          .setPlaceholder('Escolha o membro para adicionar ao ticket...')
          .setMaxValues(1);

        const row = new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(selectUser);
        await interaction.reply({
          content: 'Selecione o membro que deseja adicionar a este ticket:',
          components: [row],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // Processar inclusão do membro selecionado
      if (customId === 'ticket_select_add_user' && interaction.isUserSelectMenu()) {
        const targetUserId = interaction.values[0];
        if (!targetUserId) return;

        const targetUser = await client.users.fetch(targetUserId).catch(() => null);
        const textCh = channel as TextChannel;

        await textCh.permissionOverwrites.edit(targetUserId, {
          ViewChannel: true,
          SendMessages: true,
        });

        if (ticket.voiceChannelId) {
          const voiceCh = await guild.channels.fetch(ticket.voiceChannelId).catch(() => null);
          if (voiceCh && 'permissionOverwrites' in voiceCh) {
            await (voiceCh as VoiceChannel).permissionOverwrites.edit(targetUserId, {
              ViewChannel: true,
              Connect: true,
              Speak: true,
            });
          }
        }

        await interaction.reply({
          content: `✅ ${targetUser ?? 'O membro'} foi adicionado ao ticket com sucesso.`,
          flags: MessageFlags.Ephemeral,
        });
        await textCh.send({ content: `➕ ${user} adicionou <@${targetUserId}> a este ticket.` });
        return;
      }

      // ➖ Remover Membro Menu
      if (customId === 'ticket_remove_member') {
        const selectUser = new UserSelectMenuBuilder()
          .setCustomId('ticket_select_remove_user')
          .setPlaceholder('Escolha o membro para remover do ticket...')
          .setMaxValues(1);

        const row = new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(selectUser);
        await interaction.reply({
          content: 'Selecione o membro que deseja remover deste ticket:',
          components: [row],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // Processar remoção do membro selecionado
      if (customId === 'ticket_select_remove_user' && interaction.isUserSelectMenu()) {
        const targetUserId = interaction.values[0];
        if (!targetUserId) return;

        const targetUser = await client.users.fetch(targetUserId).catch(() => null);
        const textCh = channel as TextChannel;

        await textCh.permissionOverwrites.delete(targetUserId);

        if (ticket.voiceChannelId) {
          const voiceCh = await guild.channels.fetch(ticket.voiceChannelId).catch(() => null);
          if (voiceCh && 'permissionOverwrites' in voiceCh) {
            await (voiceCh as VoiceChannel).permissionOverwrites.delete(targetUserId);
          }
        }

        await interaction.reply({
          content: `✅ ${targetUser ?? 'O membro'} foi removido do ticket.`,
          flags: MessageFlags.Ephemeral,
        });
        await textCh.send({ content: `➖ ${user} removeu <@${targetUserId}> deste ticket.` });
        return;
      }

      // 👋 Saudação
      if (customId === 'ticket_greeting') {
        const greeting = settings.ticket.defaultMessages[0] ?? 'Olá! Em que podemos ajudar você hoje?';
        await interaction.reply({
          content: `👋 **${user.username}**: ${greeting}`,
        });
        return;
      }

      // 🔒 Fechar Ticket
      if (customId === 'ticket_close') {
        await interaction.reply({ content: '🔒 Fechando ticket e removendo canais em 5 segundos...' });

        const messages = channel && 'messages' in channel
          ? await (channel as TextChannel).messages.fetch({ limit: 100 }).catch(() => null)
          : null;

        const transcript = messages
          ? [...messages.values()]
              .reverse()
              .filter((m) => !m.author.bot || m.embeds.length > 0)
              .map((m) => ({
                authorId: m.author.id,
                authorTag: m.author.tag,
                content: m.content || (m.embeds.length ? '[Embed]' : '[Sem conteúdo]'),
                timestamp: m.createdAt.toISOString(),
              }))
          : [];

        await ticketStore.closeTicket(ticket.id, transcript);

        // Enviar mensagem na DM pedindo avaliação de 1 a 5 estrelas
        const ticketOpener = await client.users.fetch(ticket.userId).catch(() => null);
        if (ticketOpener) {
          const rateEmbed = new EmbedBuilder()
            .setColor(defaultColor || roxyEmbedColor)
            .setTitle('⭐ Avalie seu Atendimento — Venoy Support')
            .setDescription(
              `Seu ticket no servidor **${guild.name}** foi encerrado.\n\n` +
                `Como você avalia a qualidade do seu atendimento? Clique em uma das opções de 1 a 5 estrelas abaixo:`,
            )
            .setFooter({ text: 'Sua avaliação nos ajuda a melhorar nosso suporte constantemente!' })
            .setTimestamp();

          const rateRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`rate_stars:${guild.id}:1`).setLabel('⭐ 1').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`rate_stars:${guild.id}:2`).setLabel('⭐⭐ 2').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`rate_stars:${guild.id}:3`).setLabel('⭐⭐⭐ 3').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`rate_stars:${guild.id}:4`).setLabel('⭐⭐⭐⭐ 4').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`rate_stars:${guild.id}:5`).setLabel('⭐⭐⭐⭐⭐ 5').setStyle(ButtonStyle.Success),
          );

          await ticketOpener.send({ embeds: [rateEmbed], components: [rateRow] }).catch(() => undefined);
        }

        setTimeout(async () => {
          if (ticket.voiceChannelId) {
            const voiceCh = await guild.channels.fetch(ticket.voiceChannelId).catch(() => null);
            if (voiceCh && 'delete' in voiceCh) {
              await voiceCh.delete().catch(() => undefined);
            }
          }

          if (channel && 'delete' in channel) {
            await (channel as TextChannel).delete().catch(() => undefined);
          }
        }, 5000);
        return;
      }
      return;
    }

    // ─── Slash Commands Listener ───
    if (!interaction.isChatInputCommand()) return;

    const command = commandMap.get(interaction.commandName);
    if (!command || (!interaction.inGuild() && !command.inDirectMessages)) {
      const content = command
        ? 'Use este comando dentro de um servidor. Digite /ajuda para ver as opções na DM.'
        : 'Este comando foi atualizado. Abra o menu de comandos do Discord e tente novamente.';
      await interaction.reply({ content, ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}) });
      return;
    }

    if (interaction.guildId && !(store.get(interaction.guildId).commands[command.key] ?? true)) {
      await interaction.reply({
        content: `O comando **/${command.data.name}** está desativado aqui. Use **/ajuda** para ver os recursos habilitados.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await command.execute(interaction, ctx);
  }

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      await handleInteraction(interaction);
    } catch (error) {
      const action = interaction.isChatInputCommand() ? '/' + interaction.commandName : 'componente';
      logger.error('Falha na interação ' + action + '.', error);
      if (!interaction.isRepliable()) return;

      let content = 'Não consegui concluir essa ação. Confira o resultado antes de tentar novamente.';
      if (error instanceof DiscordAPIError) {
        if (error.code === RESTJSONErrorCodes.MissingAccess || error.code === RESTJSONErrorCodes.MissingPermissions) {
          content = 'A Roxy não tem acesso ou permissão para concluir a ação neste canal ou com este membro.';
        } else if (error.code === RESTJSONErrorCodes.UnknownChannel || error.code === RESTJSONErrorCodes.UnknownMessage) {
          content = 'O canal ou a mensagem desta ação não está mais disponível.';
        }
      }
      if (interaction.isChatInputCommand()) content += ` Consulte **/ajuda comando:${interaction.commandName}** para ver como usar.`;
      const payload = { content, ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral as const } : {}) };
      if (interaction.deferred && !interaction.replied && !interaction.isMessageComponent()) {
        await interaction.editReply({ content }).catch(() => undefined);
      } else if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => undefined);
      } else {
        await interaction.reply(payload).catch(() => undefined);
      }
    }
  });

  client.on(Events.Error, (error) => logger.error('Erro do cliente Discord.', error));
  client.on(Events.Warn, (warning) => logger.warn('Aviso do cliente Discord.', warning));
}
