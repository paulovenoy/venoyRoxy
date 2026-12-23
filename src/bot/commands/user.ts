import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, cardText, numberPt, roxyCard } from '../cards.js';

export const userCommand: BotCommand = {
  key: 'usuario',
  data: new SlashCommandBuilder().setName('usuario').setDescription('Mostra o perfil Discord, cargos e datas de um membro.')
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro a consultar. Padrão: você.')),
  async execute(interaction, { store, economyStore }) {
    const guild = interaction.guild;
    if (!guild) return;
    await interaction.deferReply();

    const user = interaction.options.getUser('usuario') ?? interaction.user;
    const member = await guild.members.fetch(user.id).catch(() => null);
    const avatar = member?.displayAvatarURL({ size: 512 }) ?? user.displayAvatarURL({ size: 512 });
    const settings = store.get(guild.id);
    const color = member && member.displayColor ? member.displayHexColor : settings.defaultEmbedColor;
    const card = roxyCard(color, cardText(member?.displayName ?? user.displayName), `@${cardText(user.username)} · ${user.bot ? 'Aplicativo' : 'Conta Discord'}`, avatar);
    const date = (ms: number) => `<t:${Math.floor(ms / 1000)}:D>`;
    const roles = member?.roles.cache.filter((role) => role.id !== guild.id).sort((a, b) => b.position - a.position);
    const displayed = roles?.first(10) ?? [];
    const overflow = Math.max(0, (roles?.size ?? 0) - displayed.length);
    card.addTextDisplayComponents((text) => text.setContent([
      `**ID** \`${user.id}\` · **Conta criada** ${date(user.createdTimestamp)}`,
      ...(member?.joinedTimestamp ? [`**Entrou no servidor** ${date(member.joinedTimestamp)}`] : []),
      ...(member?.premiumSinceTimestamp ? [`**Impulsiona desde** ${date(member.premiumSinceTimestamp)}`] : []),
      `**Carteira** ${numberPt.format(economyStore.getBalance(guild.id, user.id))} RoxyCoins`,
      ...(displayed.length ? [`**Cargos** ${displayed.map((role) => role.toString()).join(' ')}${overflow ? ` +${overflow}` : ''}`] : []),
    ].join('\n')));
    card.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(avatar).setLabel('Abrir avatar'),
    ));
    await interaction.editReply(cardMessage(card));
  },
};
