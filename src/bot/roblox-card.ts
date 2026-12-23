import { randomUUID } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MessageFlags, SeparatorBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import type { Interaction } from 'discord.js';
import { lookupRobloxProfile, robloxLookupMessages } from '../lib/roblox.js';
import type { RobloxProfile } from '../lib/roblox.js';
import {
  RobloxDetailsError, robloxAvatar, robloxCollection, robloxGames, robloxGroups, robloxSummary,
} from '../lib/roblox-details.js';
import type { HexColor } from '../types.js';
import { cardMessage, cardText, numberPt, roxyCard, roxyEmbedColor } from './cards.js';

const tabs = [
  { id: 'perfil', label: 'Visão geral', emoji: '🧭' },
  { id: 'avatar', label: 'Avatar e itens em uso', emoji: '👕' },
  { id: 'jogos', label: 'Experiências criadas', emoji: '🎮' },
  { id: 'favoritos', label: 'Experiências favoritas', emoji: '⭐' },
  { id: 'inventario', label: 'Inventário de avatar', emoji: '🎒' },
  { id: 'colecao', label: 'Colecionáveis', emoji: '💎' },
  { id: 'grupos', label: 'Grupos', emoji: '👥' },
] as const;

type Tab = (typeof tabs)[number]['id'];
type RobloxCard = {
  ownerId: string;
  profile: RobloxProfile;
  summary: Awaited<ReturnType<typeof robloxSummary>>;
  color: HexColor;
  expiresAt: number;
  revision: number;
  tab: Tab;
  page: number;
  previous: string | undefined;
  next: string | undefined;
  busy: boolean;
};

const sessions = new Map<string, RobloxCard>();
const lifetime = 20 * 60_000;

function addSession(value: RobloxCard) {
  for (const [key, card] of sessions) {
    if (card.expiresAt <= Date.now()) sessions.delete(key);
  }
  if (sessions.size >= 500) {
    const oldest = sessions.keys().next().value;
    if (oldest) sessions.delete(oldest);
  }
  const key = randomUUID();
  sessions.set(key, value);
  return key;
}

function catalogItem(id: number, name: string) {
  return `[${cardText(name, 65)}](https://www.roblox.com/catalog/${id})`;
}

async function render(key: string, state: RobloxCard, cursor?: string) {
  const { profile, summary, tab, color } = state;
  const selected = tabs.find((entry) => entry.id === tab)!;
  const title = tab === 'perfil' ? cardText(profile.displayName) : selected.label;
  const card = roxyCard(color, title, `**Roblox** · @${cardText(profile.name)} · \`${profile.id}\``, summary.headshot);
  state.previous = undefined;
  state.next = undefined;

  switch (tab) {
    case 'perfil': {
      const date = Math.floor(Date.parse(profile.created) / 1000);
      const metric = (name: string, value?: number) => `**${name}** ${value === undefined ? '—' : numberPt.format(value)}`;
      card.addTextDisplayComponents((text) => text.setContent([
        `Conta criada <t:${date}:D> · <t:${date}:R>`,
        profile.isBanned ? '⛔ Roblox informa que esta conta está banida.' : '🟢 Sem banimento informado pelo Roblox.',
        ...(profile.hasVerifiedBadge ? ['✅ Selo verificado'] : []),
        [metric('Amigos', summary.friends), metric('Seguidores', summary.followers), metric('Seguindo', summary.following)].join('   ·   '),
        ...(profile.description?.trim() ? [`**Sobre**\n${cardText(profile.description, 320)}`] : []),
      ].join('\n')));
      break;
    }
    case 'avatar': {
      const result = await robloxAvatar(profile.id);
      if (result.image) card.addMediaGalleryComponents(new MediaGalleryBuilder().addItems((item) =>
        item.setURL(result.image!).setDescription('Avatar de corpo inteiro no Roblox'),
      ));
      const items = result.worn?.map((item) => `• ${catalogItem(item.id, item.name)}`);
      card.addTextDisplayComponents((text) => text.setContent(items?.length
        ? `**Itens em uso**\n${items.slice(0, 20).join('\n')}`
        : result.worn ? 'O avatar não tem itens em uso listados.' : 'Os itens em uso estão indisponíveis no Roblox.'));
      break;
    }
    case 'jogos':
    case 'favoritos': {
      const result = await robloxGames(profile.id, tab === 'favoritos', cursor);
      state.previous = result.previousPageCursor ?? undefined;
      state.next = result.nextPageCursor ?? undefined;
      card.addTextDisplayComponents((text) => text.setContent(result.data.length > 0
        ? result.data.map((game) => {
          const name = cardText(game.name);
          const linked = game.rootPlace ? `[${name}](https://www.roblox.com/games/${game.rootPlace.id})` : name;
          return `• ${linked}${game.placeVisits === undefined ? '' : ` · ${numberPt.format(game.placeVisits)} visitas`}`;
        }).join('\n')
        : 'Nenhuma experiência pública nesta lista.'));
      break;
    }
    case 'inventario':
    case 'colecao': {
      const result = await robloxCollection(profile.id, tab === 'colecao', cursor);
      if (result.status === 'private') {
        card.addTextDisplayComponents((text) => text.setContent('🔒 Este jogador manteve o inventário privado.'));
        break;
      }
      state.previous = result.previousPageCursor ?? undefined;
      state.next = result.nextPageCursor ?? undefined;
      card.addTextDisplayComponents((text) => text.setContent(result.data.length > 0
        ? result.data.map((item) => `• ${catalogItem(item.id, item.name)} · ${cardText(item.detail)}`).join('\n')
        : 'Nenhum item público nesta lista.'));
      break;
    }
    case 'grupos': {
      const result = await robloxGroups(profile.id);
      const pageSize = 10;
      const page = Math.min(state.page, Math.max(1, Math.ceil(result.length / pageSize)));
      state.page = page;
      state.previous = page > 1 ? String(page - 1) : undefined;
      state.next = page * pageSize < result.length ? String(page + 1) : undefined;
      card.addTextDisplayComponents((text) => text.setContent(result.length > 0
        ? result.slice((page - 1) * pageSize, page * pageSize).map(({ group, role }) =>
          `• [${cardText(group.name, 75)}](https://www.roblox.com/communities/${group.id}) · ${cardText(role.name, 48)}`,
        ).join('\n')
        : 'Nenhum grupo público encontrado.'));
      break;
    }
  }

  return nav(card, key, state);
}

function nav(card: ReturnType<typeof roxyCard>, key: string, state: RobloxCard) {
  const id = `roxy:rbx:${key}:${state.revision}`;
  const select = new StringSelectMenuBuilder().setCustomId(`${id}:tab`).setPlaceholder('Ver mais dados deste perfil')
    .addOptions(tabs.map((tab) => ({ label: tab.label, value: tab.id, emoji: tab.emoji, default: tab.id === state.tab })));
  card.addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select));
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Perfil no Roblox').setURL(state.profile.url),
  );
  if (state.previous || state.next) {
    row.addComponents(
      new ButtonBuilder().setCustomId(`${id}:prev`).setLabel('Anterior').setStyle(ButtonStyle.Secondary).setDisabled(!state.previous),
      new ButtonBuilder().setCustomId(`${id}:next`).setLabel('Próxima').setStyle(ButtonStyle.Secondary).setDisabled(!state.next),
    );
    card.addTextDisplayComponents((text) => text.setContent(`-# Página ${state.page}`));
  }
  return cardMessage(card.addActionRowComponents(row));
}

export async function robloxReply(query: string, ownerId: string, color: HexColor = roxyEmbedColor) {
  const result = await lookupRobloxProfile(query);
  if (result.status !== 'found') {
    return { content: robloxLookupMessages[result.status], allowedMentions: { parse: [] as [] } };
  }
  const state: RobloxCard = {
    ownerId, profile: result.profile, summary: await robloxSummary(result.profile.id), color,
    expiresAt: Date.now() + lifetime, revision: 0, tab: 'perfil', page: 1,
    previous: undefined, next: undefined, busy: false,
  };
  return render(addSession(state), state);
}

export async function handleRobloxCard(interaction: Interaction): Promise<boolean> {
  if ((!interaction.isButton() && !interaction.isStringSelectMenu()) || !interaction.customId.startsWith('roxy:rbx:')) return false;
  const [, , key, revision, action] = interaction.customId.split(':');
  const state = key ? sessions.get(key) : undefined;
  const visibility = interaction.inGuild() ? { flags: MessageFlags.Ephemeral as const } : {};
  if (!state || !key || state.expiresAt <= Date.now()) {
    await interaction.reply({ content: 'Esta consulta expirou. Faça uma nova busca com /roblox.', ...visibility });
    return true;
  }
  if (state.ownerId !== interaction.user.id || state.busy || String(state.revision) !== revision) {
    await interaction.reply({ content: state.ownerId !== interaction.user.id
      ? 'Abra sua própria consulta com /roblox para navegar.'
      : 'Aguarde a atualização do cartão.', ...visibility });
    return true;
  }

  const tab = interaction.isStringSelectMenu() && action === 'tab'
    ? tabs.find((entry) => entry.id === interaction.values[0])?.id : undefined;
  const cursor = action === 'next' ? state.next : action === 'prev' ? state.previous : undefined;
  if (!tab && !cursor) {
    await interaction.deferUpdate();
    return true;
  }

  state.busy = true;
  const updated: RobloxCard = {
    ...state, tab: tab ?? state.tab,
    page: tab ? 1 : Math.max(1, state.page + (action === 'next' ? 1 : -1)),
    revision: state.revision + 1, expiresAt: Date.now() + lifetime, busy: false,
  };
  try {
    await interaction.deferUpdate();
    let payload;
    try {
      payload = await render(key, updated, cursor);
    } catch (error) {
      const status = error instanceof RobloxDetailsError ? error.status : undefined;
      const reason = status === 401 || status === 403
        ? 'O Roblox não disponibiliza esta seção publicamente para este perfil.'
        : status === 429
          ? 'O Roblox limitou as consultas desta seção. Aguarde alguns instantes antes de tentar de novo.'
          : 'O Roblox não respondeu a esta seção. Você pode tentar de novo no menu.';
      const card = roxyCard(state.color, 'Dados do Roblox', `@${cardText(state.profile.name)}`, state.summary.headshot);
      card.addTextDisplayComponents((text) => text.setContent(reason));
      updated.previous = undefined;
      updated.next = undefined;
      payload = nav(card, key, updated);
    }
    await interaction.editReply(payload);
    sessions.set(key, updated);
  } finally {
    state.busy = false;
  }
  return true;
}
