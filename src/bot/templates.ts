import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits,
} from 'discord.js';
import type { Client, Guild, MessageCreateOptions } from 'discord.js';
import { z } from 'zod';
import { roxyEmbedColor } from '../lib/brand.js';
import { logger } from '../lib/logger.js';
import type { ConfigStore } from '../config/store.js';
import type { HexColor } from '../types.js';

const snowflake = z.string().regex(/^\d{16,22}$/);
const mediaUrl = z.url({ protocol: /^https?$/ });
const button = z.union([
  z.object({ label: z.string().min(1).max(80), url: mediaUrl, emoji: z.string().optional() }),
  z.object({
    label: z.string().min(1).max(80), customId: z.string().min(1).max(100),
    style: z.enum(['Primary', 'Secondary', 'Success', 'Danger']).optional(), emoji: z.string().optional(),
  }),
]);
const configuration = z.object({
  guildId: snowflake,
  publishRevision: z.string().regex(/^[a-z\d-]{1,24}$/).optional(),
  defaultThumbnail: mediaUrl.optional(),
  templates: z.array(z.object({
    key: z.string().regex(/^[a-z\d-]{1,32}$/),
    channelId: snowflake,
    channelName: z.string(),
    embed: z.object({
      title: z.string().min(1).max(256),
      description: z.string().min(1).max(4096),
      thumbnail: mediaUrl.optional(),
      image: mediaUrl.optional(),
      fields: z.array(z.object({
        name: z.string().min(1).max(256), value: z.string().min(1).max(1024), inline: z.boolean().optional(),
      })).max(25).optional(),
      footer: z.object({ text: z.string().min(1).max(2048), iconURL: mediaUrl.optional() }).optional(),
    }),
    buttons: z.array(button).max(5).optional(),
    ticketTrigger: z.boolean().optional(),
  })).min(1).max(40).refine((items) => new Set(items.map((item) => item.key)).size === items.length),
});

export type TemplateConfig = z.infer<typeof configuration>;
export type ChannelTemplate = TemplateConfig['templates'][number];

export async function readTemplates(): Promise<TemplateConfig> {
  return configuration.parse(JSON.parse(await readFile(resolve('data/channel-templates.json'), 'utf8')));
}

export function templateMessage(
  template: ChannelTemplate, config: TemplateConfig, color: HexColor = roxyEmbedColor,
): MessageCreateOptions {
  const { embed: data } = template;
  const embed = new EmbedBuilder().setColor(color).setTitle(data.title).setDescription(data.description);
  const thumbnail = data.thumbnail ?? config.defaultThumbnail;
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (data.image) embed.setImage(data.image);
  if (data.footer) {
    const iconURL = data.footer.iconURL ?? thumbnail;
    embed.setFooter({ text: data.footer.text, ...(iconURL ? { iconURL } : {}) });
  }
  if (data.fields?.length) embed.addFields(data.fields.map(({ name, value, inline }) => ({ name, value, inline: inline ?? false })));

  const buttons = (template.buttons ?? []).map((action) => {
    const item = new ButtonBuilder().setLabel(action.label);
    if (action.emoji) item.setEmoji(action.emoji);
    return 'url' in action ? item.setStyle(ButtonStyle.Link).setURL(action.url)
      : item.setStyle(ButtonStyle[action.style ?? 'Primary']).setCustomId(action.customId);
  });
  if (template.ticketTrigger) {
    buttons.unshift(new ButtonBuilder().setCustomId('ticket_open_panel_trigger')
      .setLabel('Abrir atendimento').setStyle(ButtonStyle.Secondary));
  }
  const components: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < buttons.length; i += 5) {
    components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons.slice(i, i + 5)));
  }
  return {
    embeds: [embed], components, allowedMentions: { parse: [] }, flags: MessageFlags.SuppressNotifications,
  };
}

export async function templateChannel(guild: Guild, channelId: string) {
  const channel = await guild.channels.fetch(channelId);
  if (!channel || channel.guildId !== guild.id || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) {
    throw new Error('Canal de texto ou anúncios não encontrado neste servidor.');
  }
  const bot = guild.members.me ?? await guild.members.fetchMe();
  if (!channel.permissionsFor(bot).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    throw new Error('A Roxy precisa ver o canal, enviar mensagens e inserir links.');
  }
  return channel;
}

const receipt = z.record(z.string(), snowflake);
let startupPublication: Promise<void> | undefined;

async function publishRevision(client: Client<true>, store: ConfigStore) {
  const config = await readTemplates();
  const revision = config.publishRevision;
  if (!revision) return;

  const statePath = resolve('data/template-publications.json');
  let sent: z.infer<typeof receipt>;
  try {
    sent = receipt.parse(JSON.parse(await readFile(statePath, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    sent = {};
  }

  const guild = client.guilds.cache.get(config.guildId) ?? await client.guilds.fetch(config.guildId);
  const settings = store.get(guild.id);
  if (!settings.commands.template) {
    logger.warn(`Publicação ${revision} pendente: o comando template está desativado no servidor configurado.`);
    return;
  }

  let published = 0;
  let already = 0;
  let failed = 0;
  for (const [index, template] of config.templates.entries()) {
    const key = `${revision}:${guild.id}:${template.channelId}:${template.key}`;
    if (sent[key]) {
      already++;
      continue;
    }

    let messageId: string;
    try {
      const channel = await templateChannel(guild, template.channelId);
      const message = await channel.send({
        ...templateMessage(template, config, settings.defaultEmbedColor),
        nonce: `${revision.slice(0, 12)}-${channel.id.slice(-8)}-${index}`,
        enforceNonce: true,
      });
      messageId = message.id;
      logger.info(`Template ${template.key} publicado em ${message.url}.`);
    } catch (error) {
      failed++;
      logger.warn(`Falha ao publicar template ${template.key} no canal ${template.channelId}.`, error);
      continue;
    }

    sent[key] = messageId;
    const temporary = statePath + '.tmp';
    await writeFile(temporary, JSON.stringify(sent, null, 2) + '\n', 'utf8');
    await rename(temporary, statePath);
    published++;
  }
  logger.info(`Templates ${revision}: ${published} publicados, ${already} já publicados, ${failed} falhas de ${config.templates.length} canais.`);
}

export function publishConfiguredRevision(client: Client<true>, store: ConfigStore): Promise<void> {
  return startupPublication ??= publishRevision(client, store);
}
