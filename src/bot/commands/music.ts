import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder,
} from 'discord.js';
import type { ButtonInteraction, ChatInputCommandInteraction, Interaction } from 'discord.js';
import { AudioPlayerStatus } from '@discordjs/voice';
import type { BotCommand, CommandContext } from '../../types.js';
import { cardMessage, cardText, roxyCard } from '../cards.js';
import { attachmentTrack, demoTrack, music } from '../music.js';

type MusicInteraction = ChatInputCommandInteraction | ButtonInteraction;
type Session = NonNullable<ReturnType<typeof music.get>>;

function playerCard(interaction: MusicInteraction, context: CommandContext, session?: Session, notice?: string) {
  const color = context.store.get(interaction.guildId!).defaultEmbedColor;
  const card = roxyCard(color, 'Música da Roxy', session ? `Sala de voz · <#${session.channel.id}>` : 'Player do Discord');
  if (!session) {
    card.addTextDisplayComponents((text) => text.setContent(notice ?? 'Use **/musica demo** para ouvir a vinheta da Roxy ou anexe sua faixa em **/musica tocar**.'));
    return cardMessage(card);
  }
  const current = session.current;
  const status = session.player.state.status;
  const label = status === AudioPlayerStatus.Playing ? 'Tocando'
    : status === AudioPlayerStatus.Paused || status === AudioPlayerStatus.AutoPaused ? 'Em pausa'
    : current ? 'Preparando áudio' : 'Sem faixa em reprodução';
  card.addTextDisplayComponents((text) => text.setContent([
    ...(notice ? [notice] : []),
    current ? `**${label}** · ${cardText(current.name, 80)}\n-# Pedido de <@${current.requesterId}>` : `**${label}**`,
    ...(session.lastError ? [`⚠️ ${cardText(session.lastError, 180)}`] : []),
    session.queue.length ? `**Fila · ${session.queue.length}**\n${session.queue.map((track, index) => `${index + 1}. ${cardText(track.name, 80)}`).join('\n')}` : 'Fila vazia.',
  ].join('\n\n')));
  const button = (action: string, text: string, style = ButtonStyle.Secondary) =>
    new ButtonBuilder().setCustomId('roxy:music:' + action).setLabel(text).setStyle(style);
  card.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
    button('fila', 'Atualizar'),
    button(status === AudioPlayerStatus.Paused ? 'retomar' : 'pausar', status === AudioPlayerStatus.Paused ? 'Retomar' : 'Pausar').setDisabled(!current),
    button('pular', 'Pular').setDisabled(!current),
    button('parar', 'Parar', ButtonStyle.Danger),
  ));
  return cardMessage(card);
}

function control(interaction: MusicInteraction, action: string, context: CommandContext) {
  const guild = interaction.guild!;
  const session = music.get(guild.id);
  if (!session || action === 'fila') return playerCard(interaction, context, session);
  if (guild.voiceStates.cache.get(interaction.user.id)?.channelId !== session.channel.id) {
    return playerCard(interaction, context, session, 'Entre na mesma call para controlar a reprodução.');
  }
  const hostPresent = session.channel.members.has(session.hostId);
  const requester = session.current?.requesterId;
  const canControl = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
    || interaction.user.id === session.hostId || interaction.user.id === requester
    || (!hostPresent && (!requester || !session.channel.members.has(requester)));
  if (!canControl) {
    return playerCard(interaction, context, session, 'O anfitrião, quem pediu a faixa atual ou a equipe do servidor pode usar esse controle.');
  }
  if (action === 'parar') {
    music.stop(session);
    return playerCard(interaction, context, undefined, '⏹️ Reprodução encerrada e fila limpa.');
  }
  if (action === 'pular') {
    if (session.current) music.skip(session);
  } else if (action === 'pausar') {
    if (!session.player.pause()) return playerCard(interaction, context, session, 'Nenhuma faixa pronta para pausar.');
  } else if (action === 'retomar' && !session.player.unpause()) {
    return playerCard(interaction, context, session, 'Nenhuma faixa está em pausa.');
  }
  return playerCard(interaction, context, session);
}

export async function handleMusicControl(interaction: Interaction, context: CommandContext) {
  if (!interaction.isButton() || !interaction.guildId || !interaction.guild || !interaction.customId.startsWith('roxy:music:')) return false;
  if (!context.store.get(interaction.guildId).commands.musica) {
    await interaction.reply({ content: 'O player está desativado neste servidor.', flags: MessageFlags.Ephemeral });
  } else {
    await interaction.update(control(interaction, interaction.customId.slice('roxy:music:'.length), context));
  }
  return true;
}

const actions = [
  ['demo', 'Toca a vinheta original da Roxy para testar a call.'],
  ['fila', 'Mostra a faixa atual, a fila e os controles.'],
  ['pausar', 'Pausa a faixa atual.'],
  ['retomar', 'Continua a faixa pausada.'],
  ['pular', 'Passa para a próxima faixa.'],
  ['parar', 'Encerra a reprodução e limpa a fila.'],
] as const;
const data = new SlashCommandBuilder().setName('musica').setDescription('Ouça arquivos de áudio com a Roxy na call.')
  .addSubcommand((sub) => sub.setName('tocar').setDescription('Adiciona um arquivo de áudio enviado ao Discord.')
    .addAttachmentOption((opt) => opt.setName('arquivo').setDescription('Áudio de até 20 MB, como MP3, M4A, WAV ou OGG').setRequired(true)));
for (const [name, description] of actions) data.addSubcommand((sub) => sub.setName(name).setDescription(description));

export const musica: BotCommand = {
  key: 'musica',
  data,
  async execute(interaction, context) {
    const guild = interaction.guild;
    if (!guild) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const action = interaction.options.getSubcommand();
    if (action !== 'tocar' && action !== 'demo') {
      await interaction.editReply(control(interaction, action, context));
      return;
    }

    const channel = guild.voiceStates.cache.get(interaction.user.id)?.channel;
    if (channel?.type !== ChannelType.GuildVoice) {
      await interaction.editReply('Entre em uma sala de voz do servidor para começar.');
      return;
    }
    const bot = guild.members.me ?? await guild.members.fetchMe();
    if (!channel.permissionsFor(bot).has([PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
      await interaction.editReply('A Roxy precisa das permissões **Conectar** e **Falar** nessa sala.');
      return;
    }

    const track = action === 'demo' ? demoTrack(interaction.user.id)
      : attachmentTrack(interaction.options.getAttachment('arquivo', true), interaction.user.id);
    if (!track) {
      await interaction.editReply('Envie um áudio de até **20 MB** em MP3, M4A, WAV, AAC, FLAC, OGG, Opus ou WebM.');
      return;
    }
    const result = music.add(channel, track);
    if (result.status !== 'added') {
      await interaction.editReply(result.status === 'other' ? 'A Roxy já está tocando em outra call deste servidor.'
        : result.status === 'full' ? 'A fila já tem 10 faixas aguardando.' : 'O limite de players simultâneos foi atingido. Tente em instantes.');
      return;
    }
    await interaction.editReply(playerCard(interaction, context, result.session,
      result.session.current !== track ? '➕ Faixa adicionada à fila.' : undefined));
  },
};
