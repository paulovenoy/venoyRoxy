import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, escapeMarkdown,
} from 'discord.js';
import type { Interaction, Message } from 'discord.js';
import { dashboardEnv } from '../env.js';
import { lookupRobloxProfile, robloxLookupMessages } from '../lib/roblox.js';

const theme = '#9CDF05';
const privateActions = {
  menu: 'roxy:private:menu',
  support: 'roxy:private:support',
  roblox: 'roxy:private:roblox',
  lookup: 'roxy:private:lookup',
} as const;

const lookupCooldowns = new Map<string, number>();
const messageCooldowns = new Map<string, number>();

export function takePrivateCooldown(userId: string, cooldowns = lookupCooldowns): boolean {
  const now = Date.now();
  if ((cooldowns.get(userId) ?? 0) > now) return false;
  if (cooldowns.size >= 1000) {
    for (const [id, until] of cooldowns) {
      if (until <= now) cooldowns.delete(id);
    }
    if (cooldowns.size >= 1000) return false;
  }
  cooldowns.set(userId, now + 4000);
  return true;
}

export function dashboardUrl(path = '/dashboard'): string | undefined {
  if (!dashboardEnv) return undefined;
  const url = new URL(path, dashboardEnv.DISCORD_REDIRECT_URI);
  return url.protocol === 'https:' ? url.href : undefined;
}

export function privateMenu() {
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(privateActions.roblox).setLabel('Consultar Roblox').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(privateActions.support).setLabel('Como pedir suporte').setStyle(ButtonStyle.Secondary),
  );
  const url = dashboardUrl();
  if (url) buttons.addComponents(new ButtonBuilder().setURL(url).setLabel('Painel web').setStyle(ButtonStyle.Link));

  const embed = new EmbedBuilder().setColor(theme).setTitle('Oi, eu sou a Roxy 💚')
    .setDescription('Digite **roblox @usuário** para consultar um perfil, **suporte** para ajuda com tickets ou **menu** para voltar aqui.');
  return { embeds: [embed], components: [buttons], allowedMentions: { parse: [] as [] } };
}

export function supportInstructions() {
  const embed = new EmbedBuilder().setColor(theme).setTitle('Suporte da sua comunidade')
    .setDescription('No servidor em que você precisa de ajuda, use **/ticket abrir** ou o painel de tickets do servidor. Você poderá acompanhar a resposta da equipe no canal criado.')
    .addFields({ name: 'Erro ou dúvida', value: 'Conte o que você tentou e descreva o que aconteceu. Se mandar uma captura de tela, oculte seus dados pessoais.' });
  return { embeds: [embed] };
}

export async function robloxReply(query: string) {
  const result = await lookupRobloxProfile(query);
  if (result.status !== 'found') {
    return { content: robloxLookupMessages[result.status], allowedMentions: { parse: [] as [] } };
  }
  const { profile } = result;
  return {
    embeds: [
      new EmbedBuilder().setColor(theme).setTitle(escapeMarkdown(profile.displayName)).setURL(profile.url)
        .setDescription(`@${escapeMarkdown(profile.name)}`)
        .addFields(
          { name: 'ID', value: String(profile.id), inline: true },
          { name: 'Conta criada', value: `<t:${Math.floor(Date.parse(profile.created) / 1000)}:D>`, inline: true },
          { name: 'Situação', value: profile.isBanned ? 'Banida' : 'Sem banimento informado', inline: true },
          { name: 'Selo verificado', value: profile.hasVerifiedBadge ? 'Sim' : 'Sem selo informado', inline: true },
        ).setFooter({ text: 'Dados públicos do Roblox' }),
    ],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Abrir perfil no Roblox').setURL(profile.url),
    )],
    allowedMentions: { parse: [] as [] },
  };
}

export async function handlePrivateMessage(message: Message): Promise<void> {
  if (message.channel.type !== ChannelType.DM || !takePrivateCooldown(message.author.id, messageCooldowns)) return;

  const text = message.content.trim();
  const lookup = /^!?roblox(?:\s+(.+))?$/is.exec(text);
  if (lookup?.[1]) {
    if (!takePrivateCooldown(message.author.id)) return;
    await message.channel.send(await robloxReply(lookup[1]));
  } else if (/^(?:!?suporte|ticket|erro|bug)(?:\s|$)/i.test(text)) {
    await message.channel.send(supportInstructions());
  } else if (/^!?status(?:\s|$)/i.test(text)) {
    await message.channel.send('Estou online 💚 Use **menu** para ver o que posso fazer.');
  } else {
    await message.channel.send(privateMenu());
  }
}

export async function handlePrivateInteraction(interaction: Interaction): Promise<boolean> {
  if (interaction.channel?.type !== ChannelType.DM) return false;

  if (interaction.isButton()) {
    if (interaction.customId === privateActions.roblox) {
      const input = new TextInputBuilder().setCustomId('perfil').setLabel('Usuário, ID ou link do perfil')
        .setStyle(TextInputStyle.Short).setMaxLength(180).setRequired(true);
      await interaction.showModal(
        new ModalBuilder().setCustomId(privateActions.lookup).setTitle('Consultar perfil do Roblox')
          .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)),
      );
      return true;
    }
    if (interaction.customId === privateActions.support) {
      const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(privateActions.menu).setLabel('Voltar ao menu').setStyle(ButtonStyle.Secondary),
      );
      await interaction.update({ ...supportInstructions(), components: [buttons] });
      return true;
    }
    if (interaction.customId === privateActions.menu) {
      await interaction.update(privateMenu());
      return true;
    }
  }

  if (interaction.isModalSubmit() && interaction.customId === privateActions.lookup) {
    if (!takePrivateCooldown(interaction.user.id)) {
      await interaction.reply('Aguarde alguns segundos antes de consultar outro perfil.');
      return true;
    }
    await interaction.deferReply();
    await interaction.editReply(await robloxReply(interaction.fields.getTextInputValue('perfil')));
    return true;
  }

  return false;
}
