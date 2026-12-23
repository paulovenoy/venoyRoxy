import { ChannelType, DiscordAPIError, MessageFlags, PermissionFlagsBits, RESTJSONErrorCodes, SlashCommandBuilder } from 'discord.js';
import type { ChatInputCommandInteraction, Guild, GuildMember, Role } from 'discord.js';
import { levelsTitle, maxDisplayedLevel, rankLabel } from '../../config/xp-ranks.js';
import type { XpRoleSettings } from '../../config/xp-ranks.js';
import type { BotCommand, CommandContext, HexColor } from '../../types.js';
import { cardMessage, cardText, roxyCard } from '../cards.js';
import { roxyEmbedColor } from '../../lib/brand.js';
import { syncXpRole, usableXpRole } from '../xp-roles.js';

const editing = new Set<string>();

function detailCard(config: XpRoleSettings, subtitle: string) {
  return roxyCard(roxyEmbedColor, levelsTitle, subtitle).addTextDisplayComponents((text) => text.setContent(
    config.ranks.map((rank, index) => `**${index + 1}.** ${rank.roleId
      ? `<@&${rank.roleId}>` : cardText(rankLabel(config.ranks, index))}`).join('\n')
      + '\n\n-# A última faixa também vale acima do nível 120. Consulte seu progresso em /rank.',
  ));
}

function canChange(role: Role, actor: GuildMember): boolean {
  return usableXpRole(role) && (actor.id === actor.guild.ownerId || actor.roles.highest.comparePositionTo(role) > 0);
}

async function install(guild: Guild, actor: GuildMember, store: CommandContext['store']): Promise<XpRoleSettings> {
  await guild.roles.fetch();
  let { xpRoles } = store.get(guild.id);
  const separator = xpRoles.separatorId ? guild.roles.cache.get(xpRoles.separatorId) : undefined;
  const known = [separator, ...xpRoles.ranks.map(({ roleId }) => roleId ? guild.roles.cache.get(roleId) : undefined)];
  if (known.some((role) => role && !canChange(role, actor))) {
    throw new Error('Uma faixa existente está acima da hierarquia da Roxy ou recebeu permissões.');
  }

  const reason = 'Configuração de cargos de XP da Roxy';
  let separatorId = separator?.id;
  if (!separatorId) {
    separatorId = (await guild.roles.create({ name: levelsTitle, permissions: [], reason })).id;
    const id = separatorId;
    xpRoles = (await store.update(guild.id, (settings) => ({
      ...settings, xpRoles: { ...settings.xpRoles, separatorId: id },
    }))).xpRoles;
  }

  for (const [index, rank] of xpRoles.ranks.entries()) {
    if (rank.roleId && guild.roles.cache.has(rank.roleId)) continue;
    const role = await guild.roles.create({
      name: rankLabel(xpRoles.ranks, index),
      colors: { primaryColor: rank.color }, permissions: [], mentionable: false, hoist: false, reason,
    });
    xpRoles = (await store.update(guild.id, (settings) => ({
      ...settings, xpRoles: {
        ...settings.xpRoles,
        ranks: settings.xpRoles.ranks.map((current, i) => i === index ? { ...current, roleId: role.id } : current),
      },
    }))).xpRoles;
  }

  // Discord lista os cargos do maior para o menor índice visual.
  const positions = [...xpRoles.ranks].reverse().map(({ roleId }, index) => ({ role: roleId!, position: index + 1 }));
  positions.push({ role: separatorId, position: positions.length + 1 });
  await guild.roles.setPositions(positions);

  return (await store.update(guild.id, (settings) => ({
    ...settings, xpRoles: { ...settings.xpRoles, enabled: true },
  }))).xpRoles;
}

async function customize(interaction: ChatInputCommandInteraction, guild: Guild, actor: GuildMember, { store }: CommandContext) {
  const xp = store.get(guild.id).xpRoles;
  const index = interaction.options.getInteger('faixa', true) - 1;
  const previous = xp.ranks[index];
  const name = interaction.options.getString('nome')?.trim();
  const color = interaction.options.getString('cor')?.trim().toUpperCase();
  const minLevel = interaction.options.getInteger('inicio');
  if (!previous || (name === undefined && color === undefined && minLevel === null)) {
    await interaction.editReply('Escolha a faixa e informe pelo menos um ajuste: nome, cor ou nível inicial.');
    return;
  }
  if (name !== undefined && (name.length === 0 || /^@(everyone|here)$/i.test(name))) {
    await interaction.editReply('Use um nome de cargo válido.');
    return;
  }
  if (color !== undefined && !/^#[0-9A-F]{6}$/.test(color)) {
    await interaction.editReply('Informe a cor em hexadecimal, por exemplo #FACC15.');
    return;
  }
  const start = minLevel ?? previous.minLevel;
  if ((index === 0 && start !== 0) || (index > 0 && start <= xp.ranks[index - 1]!.minLevel)
    || (xp.ranks[index + 1] && start >= xp.ranks[index + 1]!.minLevel) || start > maxDisplayedLevel) {
    await interaction.editReply('A primeira faixa começa no nível 0. O início das outras deve ficar entre as faixas vizinhas.');
    return;
  }
  const ranks = xp.ranks.map((rank, i) => i === index
    ? { ...rank, name: name ?? rank.name, color: (color as HexColor | undefined) ?? rank.color, minLevel: start }
    : rank);
  const indexes = new Set([index]);
  if (index > 0 && start !== previous.minLevel) indexes.add(index - 1);
  await guild.roles.fetch();
  const edits = [...indexes].flatMap((i) => {
    const id = ranks[i]!.roleId;
    const role = id ? guild.roles.cache.get(id) : undefined;
    return role ? [{ role, i }] : [];
  });
  if (edits.some(({ role }) => !canChange(role, actor))) {
    await interaction.editReply('A Roxy precisa estar acima dos cargos de XP, e esses cargos devem estar sem permissões de servidor.');
    return;
  }
  for (const { role, i } of edits) {
    await role.edit({ name: rankLabel(ranks, i), colors: { primaryColor: ranks[i]!.color }, reason: 'Faixa de XP personalizada' });
  }
  const saved = await store.update(guild.id, (settings) => ({ ...settings, xpRoles: { ...settings.xpRoles, ranks } }));
  await interaction.editReply(cardMessage(detailCard(saved.xpRoles, `Faixa ${index + 1} atualizada · ${cardText(rankLabel(ranks, index))}`)));
}

async function publish(interaction: ChatInputCommandInteraction, guild: Guild, { store }: CommandContext) {
  const config = store.get(guild.id).xpRoles;
  if (!config.enabled) {
    await interaction.editReply('Use **/niveis instalar** antes de publicar o painel.');
    return;
  }
  const channels = await guild.channels.fetch();
  const category = channels.find((channel) => channel?.type === ChannelType.GuildCategory && channel.name === levelsTitle)
    ?? await guild.channels.create({ name: levelsTitle, type: ChannelType.GuildCategory, reason: 'Categoria do painel de XP da Roxy' });
  const existing = channels.find((channel) => channel?.type === ChannelType.GuildText && channel.parentId === category.id && channel.name === 'cargos-xp');
  const channel = existing?.type === ChannelType.GuildText ? existing : await guild.channels.create({
    name: 'cargos-xp', type: ChannelType.GuildText, parent: category.id, topic: 'Faixas de XP da Roxy. Veja seu progresso com /rank.',
  });

  const message = cardMessage(detailCard(config, 'Suba de nível conversando no servidor'));
  const previous = config.panel?.channelId === channel.id ? await channel.messages.fetch(config.panel.messageId).catch((error) => {
    if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) return null;
    throw error;
  }) : null;

  const posted = previous?.author.id === guild.client.user.id ? await previous.edit(message) : await channel.send(message);
  await store.update(guild.id, (settings) => ({
    ...settings, xpRoles: { ...settings.xpRoles, panel: { channelId: channel.id, messageId: posted.id } },
  }));
  await interaction.editReply(`Painel publicado em <#${channel.id}>. [Abrir painel de níveis](${posted.url})`);
}

export const niveis: BotCommand = {
  key: 'niveis',
  data: new SlashCommandBuilder().setName('niveis').setDescription('Instala e personaliza os cargos de progressão por XP.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) => sub.setName('instalar').setDescription('Cria e organiza o separador e as 12 faixas de XP.'))
    .addSubcommand((sub) => sub.setName('painel').setDescription('Exibe as faixas de XP configuradas neste servidor.'))
    .addSubcommand((sub) => sub.setName('publicar').setDescription('Publica o guia no canal cargos-xp da categoria LEVELS.'))
    .addSubcommand((sub) => sub.setName('personalizar').setDescription('Altera nome, cor ou nível inicial de uma faixa.')
      .addIntegerOption((opt) => opt.setName('faixa').setDescription('Número mostrado no painel, de 1 a 12').setMinValue(1).setMaxValue(12).setRequired(true))
      .addStringOption((opt) => opt.setName('nome').setDescription('Nome da faixa, sem o intervalo de níveis').setMaxLength(75))
      .addStringOption((opt) => opt.setName('cor').setDescription('Cor em hexadecimal, como #FACC15').setMaxLength(7))
      .addIntegerOption((opt) => opt.setName('inicio').setDescription('Primeiro nível da faixa').setMinValue(0).setMaxValue(120)))
    .addSubcommand((sub) => sub.setName('sincronizar').setDescription('Atualiza os cargos de XP de um membro ou do servidor.')
      .addUserOption((opt) => opt.setName('membro').setDescription('Se vazio, confere todos os membros do servidor.'))),
  async execute(interaction, context) {
    const guild = interaction.guild;
    if (!guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
      await interaction.reply({ content: 'Você precisa da permissão **Gerenciar cargos**.', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const action = interaction.options.getSubcommand();
    const { store, levelStore } = context;
    if (action === 'painel') {
      const config = store.get(guild.id).xpRoles;
      await interaction.editReply(cardMessage(detailCard(config, config.enabled ? 'Progressão ativa' : 'Prévia das 12 faixas · use /niveis instalar')));
      return;
    }

    const bot = guild.members.me ?? await guild.members.fetchMe();
    if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) {
      await interaction.editReply('A Roxy precisa da permissão **Gerenciar cargos**, com o cargo dela acima do separador LEVELS.');
      return;
    }
    if (editing.has(guild.id)) {
      await interaction.editReply('Já há uma alteração de cargos de XP em andamento neste servidor.');
      return;
    }

    editing.add(guild.id);
    try {
      if (action === 'publicar') {
        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels) || !bot.permissions.has(PermissionFlagsBits.ManageChannels)) {
          await interaction.editReply('Você e a Roxy precisam de **Gerenciar canais** para publicar na categoria LEVELS.');
          return;
        }
        await publish(interaction, guild, context);
      } else if (action === 'sincronizar') {
        const target = interaction.options.getUser('membro');
        const messages = {
          updated: 'Cargo de XP sincronizado.',
          already: 'O membro já está com os cargos de XP corretos.',
          disabled: 'Use **/niveis instalar** e confira se o sistema de XP está habilitado.',
          blocked: 'Confira se o cargo da faixa existe, está abaixo da Roxy e não tem permissões adicionais.',
        };
        const config = store.get(guild.id);
        if (!config.xpRoles.enabled || !config.levelSystem.enabled) {
          await interaction.editReply(messages.disabled);
          return;
        }
        if (target) {
          const member = await guild.members.fetch(target.id);
          await interaction.editReply(messages[await syncXpRole(member, store, levelStore)]);
          return;
        }
        await interaction.editReply('Conferindo os cargos de XP de todos os membros. Aguarde o resultado.');
        const members = [...(await guild.members.fetch()).values()].filter((member) => !member.user.bot);
        const counts = { updated: 0, already: 0, disabled: 0, blocked: 0 };
        for (let i = 0; i < members.length; i += 5) {
          const batch = await Promise.all(members.slice(i, i + 5).map((member) =>
            syncXpRole(member, store, levelStore).catch(() => 'blocked' as const)));
          for (const result of batch) counts[result]++;
        }
        await interaction.editReply(`Sincronização concluída. **${counts.updated}** atualizados, **${counts.already}** já corretos e **${counts.blocked + counts.disabled}** sem alteração por hierarquia, permissões ou configuração.`);
      } else {
        const actor = await guild.members.fetch(interaction.user.id);
        if (action === 'personalizar') await customize(interaction, guild, actor, context);
        else {
          const config = await install(guild, actor, store);
          await interaction.editReply(cardMessage(detailCard(config, 'Cargos instalados · use /niveis publicar para criar a vitrine')));
        }
      }
    } finally {
      editing.delete(guild.id);
    }
  },
};
