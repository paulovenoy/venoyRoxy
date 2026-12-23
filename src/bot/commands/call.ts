import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
} from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, cardText, roxyCard } from '../cards.js';
import { voiceRooms } from '../voice-rooms.js';

export const call: BotCommand = {
  key: 'call',
  data: new SlashCommandBuilder().setName('call').setDescription('Crie e gerencie uma sala de voz temporária para seu grupo.')
    .addSubcommand((sub) => sub.setName('criar').setDescription('Cria uma sala de voz no servidor.')
      .addStringOption((opt) => opt.setName('nome').setDescription('Nome da sala de voz').setMinLength(2).setMaxLength(80).setRequired(true))
      .addBooleanOption((opt) => opt.setName('privada').setDescription('Restringe a entrada a pessoas convidadas'))
      .addIntegerOption((opt) => opt.setName('limite').setDescription('Número de lugares na sala').setMinValue(2).setMaxValue(25)))
    .addSubcommand((sub) => sub.setName('convidar').setDescription('Libera o acesso à sua sala privada para um membro.')
      .addUserOption((opt) => opt.setName('usuario').setDescription('Membro que vai entrar na sala').setRequired(true)))
    .addSubcommand((sub) => sub.setName('fechar').setDescription('Encerra sua sala temporária.')),
  async execute(interaction, { store }) {
    const guild = interaction.guild;
    if (!guild) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const action = interaction.options.getSubcommand();
    const bot = guild.members.me ?? await guild.members.fetchMe();
    const own = await voiceRooms.owned(guild.id, interaction.user.id);

    if (action === 'criar') {
      const name = interaction.options.getString('nome', true).trim();
      if (name.length < 2) {
        await interaction.editReply('Escolha um nome com pelo menos duas letras ou caracteres.');
        return;
      }
      const parent = interaction.channel && 'parent' in interaction.channel ? interaction.channel.parent : null;
      const botPermissions = parent?.permissionsFor(bot) ?? bot.permissions;
      if (!botPermissions.has(PermissionFlagsBits.ManageChannels)) {
        await interaction.editReply('A Roxy precisa da permissão **Gerenciar canais** nesta categoria.');
        return;
      }
      const isPrivate = interaction.options.getBoolean('privada') ?? false;
      const result = await voiceRooms.create(guild.id, interaction.user.id, isPrivate, () => guild.channels.create({
        name: '🔊・' + name,
        type: ChannelType.GuildVoice,
        userLimit: interaction.options.getInteger('limite') ?? 0,
        ...(parent?.type === ChannelType.GuildCategory ? { parent: parent.id } : {}),
        ...(isPrivate ? {
          permissionOverwrites: [
            { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
            { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
            { id: bot.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
          ],
        } : {}),
        reason: 'Sala de voz temporária solicitada por ' + interaction.user.id,
      }));

      if (result.status !== 'created') {
        await interaction.editReply(result.status === 'limit' ? 'O servidor atingiu o limite de 10 salas temporárias.'
          : own ? `Você já tem uma sala temporária. Abra <#${own.channelId}> ou encerre com **/call fechar**.` : 'A criação de uma sala sua já está em andamento.');
        return;
      }

      const voice = result.channel;
      const card = roxyCard(store.get(guild.id).defaultEmbedColor, cardText(name),
        isPrivate ? 'Sala privada · compartilhe com /call convidar' : 'Sala temporária do servidor');
      card.addTextDisplayComponents((text) => text.setContent('A sala é encerrada após 5 minutos sem pessoas na call.'));
      card.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Entrar na call').setURL(voice.url),
      ));
      await interaction.editReply(cardMessage(card));
      return;
    }

    const memberVoice = guild.voiceStates.cache.get(interaction.user.id)?.channelId;
    const room = own ?? (memberVoice ? await voiceRooms.get(memberVoice) : undefined);
    const allowed = room && (room.ownerId === interaction.user.id || interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels));
    if (!allowed) {
      await interaction.editReply('Você precisa ser o anfitrião ou ter **Gerenciar canais** na sala temporária.');
      return;
    }
    const channel = await guild.channels.fetch(room.channelId);
    if (channel?.type !== ChannelType.GuildVoice) {
      await voiceRooms.forget(room.channelId);
      await interaction.editReply('Esta sala já foi encerrada.');
      return;
    }
    if (action === 'fechar') {
      await channel.delete('Sala temporária encerrada por ' + interaction.user.id);
      await voiceRooms.forget(channel.id);
      await interaction.editReply('🔒 Sala temporária encerrada.');
      return;
    }

    const target = interaction.options.getUser('usuario', true);
    const member = await guild.members.fetch(target.id).catch(() => null);
    if (!member || target.bot) {
      await interaction.editReply('Escolha uma pessoa que faça parte deste servidor.');
      return;
    }
    if (room.isPrivate) {
      await channel.permissionOverwrites.edit(member, { ViewChannel: true, Connect: true },
        { reason: 'Convite para sala temporária da Roxy' });
    }
    if (!channel.permissionsFor(member).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])) {
      await interaction.editReply('Esse membro não tem permissão para entrar na sala.');
      return;
    }
    const invite = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Entrar na call').setURL(channel.url),
    );
    const delivered = await target.send({
      content: `🎧 **${cardText(interaction.user.displayName)}** convidou você para uma call em **${cardText(guild.name)}**.`,
      components: [invite], allowedMentions: { parse: [] },
    }).then(() => true, () => false);
    await interaction.editReply({
      content: delivered ? `✅ Convite enviado para ${target}.` : `A DM de ${target} está indisponível. Compartilhe o link da call diretamente.`,
      components: [invite], allowedMentions: { parse: [] },
    });
  },
};
