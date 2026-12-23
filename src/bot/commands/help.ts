import {
  ActionRowBuilder, ApplicationCommandOptionType, MessageFlags, SlashCommandBuilder, StringSelectMenuBuilder, TextDisplayBuilder,
} from 'discord.js';
import type { ChatInputCommandInteraction, Interaction, StringSelectMenuInteraction } from 'discord.js';
import { commands } from './index.js';
import { roxyBanner, venoyLogo } from '../../lib/brand.js';
import { cardMessage, cardText, roxyCard, roxyEmbedColor } from '../cards.js';
import type { BotCommand, CommandContext, CommandKey } from '../../types.js';

const sections = [
  { id: 'utilidades', label: 'Utilidades', emoji: '🧰', summary: 'Perfis, Roblox e status da Roxy.', keys: ['ajuda', 'painel', 'ping', 'status', 'roblox', 'avatar', 'usuario', 'servidor'] },
  { id: 'comunidade', label: 'Comunidade', emoji: '📣', summary: 'Enquetes, sorteios, avisos e sugestões.', keys: ['sugestao', 'enquete', 'sorteio', 'anunciar', 'embed', 'template', 'falar', 'dm', 'cleardm'] },
  { id: 'suporte', label: 'Suporte', emoji: '🎫', summary: 'Atendimento e gestão de tickets.', keys: ['suporte', 'ticket'] },
  { id: 'progresso', label: 'Níveis e economia', emoji: '📊', summary: 'Ranking, cargos de XP e RoxyCoins.', keys: ['rank', 'top', 'niveis', 'daily', 'saldo', 'pay', 'trabalhar', 'roubar', 'coinflip', 'gerargift', 'resgatargift'] },
  { id: 'moderacao', label: 'Moderação', emoji: '🛡️', summary: 'Configuração, canais, cargos e membros.', keys: ['config', 'ban', 'kick', 'castigo', 'descastigo', 'trancar', 'destrancar', 'lentidao', 'limpar', 'gerarkey', 'resgatarkey'] },
  { id: 'voz', label: 'Salas de voz', emoji: '🎧', summary: 'Calls temporárias e convites para membros.', keys: ['call'] },
  { id: 'diversao', label: 'Diversão', emoji: '🎲', summary: 'Desafios, dados e brincadeiras para o grupo.', keys: ['ship', 'abracar', 'beijar', '8ball', 'dado', 'escolher', 'duelo'] },
] satisfies Array<{ id: string; label: string; emoji: string; summary: string; keys: CommandKey[] }>;

type HelpInteraction = ChatInputCommandInteraction | StringSelectMenuInteraction;
type CommandOptions = NonNullable<ReturnType<BotCommand['data']['toJSON']>['options']>;

export async function handleCommandSearch(interaction: Interaction, store: CommandContext['store']) {
  if (!interaction.isAutocomplete() || !['ajuda', 'config'].includes(interaction.commandName)) return false;
  const focused = interaction.options.getFocused(true);
  const settings = interaction.guildId ? store.get(interaction.guildId) : undefined;
  const query = focused.value.trim().toLowerCase().replace(/^\//, '');
  const matches = commands
    .filter((command) => (interaction.inGuild() || command.inDirectMessages)
      && (interaction.commandName === 'config' || (settings?.commands[command.key] ?? true))
      && command.data.name.includes(query))
    .sort((a, b) => Number(b.data.name.startsWith(query)) - Number(a.data.name.startsWith(query))
      || a.data.name.localeCompare(b.data.name));
  await interaction.respond(matches.slice(0, 25).map((command) => ({ name: '/' + command.data.name, value: command.data.name })));
  return true;
}

function commandSyntax(options: CommandOptions, prefix: string): string[] {
  const nested = options.filter((option) =>
    option.type === ApplicationCommandOptionType.Subcommand || option.type === ApplicationCommandOptionType.SubcommandGroup,
  );
  if (nested.length) {
    return nested.flatMap((option) => commandSyntax(option.options ?? [], `${prefix} ${option.name}`));
  }

  const syntax = options.map((option) => ` ${option.required ? '<' : '['}${option.name}${option.required ? '>' : ']'}`).join('');
  const details = options.map((option) => {
    const choices = 'choices' in option ? option.choices?.map((choice) => cardText(choice.name, 28)).join(', ') : undefined;
    return `- **${option.name}** · ${cardText(option.description, 120)}${choices ? ` · ${choices}` : ''}`;
  });
  return [`\`${prefix}${syntax}\``, ...details];
}

function buildHelp(interaction: HelpInteraction, store: CommandContext['store'], sectionId?: string, commandName?: string) {
  const settings = interaction.guildId ? store.get(interaction.guildId) : undefined;
  const available = new Map(commands.filter((command) =>
    interaction.inGuild() ? (settings?.commands[command.key] ?? true) : command.inDirectMessages,
  ).map((command) => [command.key, command.data.toJSON()]));
  const activeSections = sections.map((section) => ({
    ...section, entries: section.keys.flatMap((key) => {
      const command = available.get(key);
      return command ? [command] : [];
    }),
  })).filter((section) => section.entries.length > 0);
  const exact = commandName ? [...available.values()].find(({ name }) => name === commandName) : undefined;
  const section = activeSections.find((entry) => exact
    ? entry.entries.some((command) => command.name === exact.name)
    : entry.id === sectionId);
  const home = !exact && !section;
  const banner = home ? { url: 'attachment://' + roxyBanner.name, alt: roxyBanner.alt } : undefined;
  const card = roxyCard(roxyEmbedColor, exact ? `/${exact.name}` : section?.label ?? 'Central da Roxy',
    exact ? exact.description : section?.summary ?? `${available.size} comandos disponíveis ${interaction.inGuild() ? 'neste servidor' : 'na sua DM'}.`,
    'attachment://' + venoyLogo.name, banner);

  if (exact) {
    const lines = commandSyntax(exact.options ?? [], `/${exact.name}`);
    const blocks: string[] = [];
    let block = '';
    for (const line of lines) {
      if (block.length + line.length + 1 > 1800) {
        blocks.push(block);
        block = '';
      }
      block += (block ? '\n' : '') + line;
    }
    if (block) blocks.push(block);
    card.addTextDisplayComponents(...blocks.map((value) => new TextDisplayBuilder().setContent(value)));
    card.addTextDisplayComponents((text) => text.setContent('-# <campo> obrigatório · [campo] opcional'));
  } else if (section) {
    card.addTextDisplayComponents((text) => text.setContent(section.entries.map((command) => {
      const cached = interaction.client.application?.commands.cache.find((registered) => registered.name === command.name);
      const label = cached ? `</${command.name}:${cached.id}>` : `**/${command.name}**`;
      return `• ${label} · ${command.description}`;
    }).join('\n')));
  } else {
    if (commandName) card.addTextDisplayComponents((text) => text.setContent(`O comando \`/${cardText(commandName, 32)}\` não está disponível aqui.`));
    card.addTextDisplayComponents((text) => text.setContent(activeSections.map((entry) =>
      `${entry.emoji} **${entry.label}** · ${entry.entries.length}\n-# ${entry.summary}`,
    ).join('\n\n') || 'Nenhum comando habilitado neste contexto.'));
  }

  const id = `roxy:help:${interaction.user.id}`;
  const menu = new StringSelectMenuBuilder().setCustomId(`${id}:categoria`).setPlaceholder('Escolher uma área da Roxy')
    .addOptions({ label: 'Início', value: 'inicio', emoji: '🏠', default: !section })
    .addOptions(activeSections.map((entry) => ({
      label: entry.label, value: entry.id, emoji: entry.emoji, description: entry.summary, default: entry === section,
    })));
  card.addActionRowComponents(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu));
  if (section) {
    const commandsMenu = new StringSelectMenuBuilder().setCustomId(`${id}:comando`).setPlaceholder('Como usar um comando')
      .addOptions(section.entries.map((command) => ({
        label: `/${command.name}`, description: command.description.slice(0, 100), value: command.name, default: command.name === exact?.name,
      })));
    card.addActionRowComponents(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(commandsMenu));
  }
  return cardMessage(card);
}

export async function handleHelpMenu(interaction: Interaction, store: CommandContext['store']): Promise<boolean> {
  if (!interaction.isStringSelectMenu() || !interaction.customId.startsWith('roxy:help:')) return false;
  const [, , owner, action] = interaction.customId.split(':');
  if (owner !== interaction.user.id) {
    await interaction.reply({
      content: 'Use /ajuda para abrir sua própria central.',
      ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}),
    });
    return true;
  }
  const value = interaction.values[0];
  await interaction.update(buildHelp(interaction, store, action === 'categoria' ? value : undefined, action === 'comando' ? value : undefined));
  return true;
}

export const helpCommand: BotCommand = {
  key: 'ajuda',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('ajuda').setDescription('Navegue pelos comandos ou abra o guia de um comando.')
    .addStringOption((opt) => opt.setName('categoria').setDescription('Área da central de ajuda')
      .addChoices(...sections.map((section) => ({ name: section.label, value: section.id }))))
    .addStringOption((opt) => opt.setName('comando').setDescription('Nome do comando, por exemplo roblox').setMaxLength(32).setAutocomplete(true)),
  async execute(interaction, { store }) {
    const name = interaction.options.getString('comando')?.trim().replace(/^\//, '').toLowerCase();
    const message = buildHelp(interaction, store, interaction.options.getString('categoria') ?? undefined, name);
    await interaction.reply({
      ...message,
      files: [
        { attachment: roxyBanner.path, name: roxyBanner.name, description: roxyBanner.alt },
        { attachment: venoyLogo.path, name: venoyLogo.name, description: 'Logotipo da Venoy' },
      ],
      flags: interaction.inGuild() ? [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] : MessageFlags.IsComponentsV2,
    });
  },
};
