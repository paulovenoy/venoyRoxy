import {
  ContainerBuilder, MediaGalleryBuilder, MessageFlags, SectionBuilder, SeparatorBuilder,
  TextDisplayBuilder, ThumbnailBuilder, escapeMarkdown, resolveColor,
} from 'discord.js';
import type { ColorResolvable } from 'discord.js';

export { roxyEmbedColor } from '../lib/brand.js';
export const numberPt = new Intl.NumberFormat('pt-BR');

export function cardText(value: string, limit = 160): string {
  return escapeMarkdown(value.replace(/\s+/g, ' ').trim().slice(0, limit))
    .replaceAll('<', '‹').replaceAll('>', '›').replaceAll('@', '@\u200b');
}

export function roxyCard(color: ColorResolvable, title: string, subtitle: string, thumbnail?: string, banner?: { url: string; alt: string }) {
  const container = new ContainerBuilder().setAccentColor(resolveColor(color));
  if (banner) container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems((item) =>
    item.setURL(banner.url).setDescription(banner.alt),
  ));
  const header = new TextDisplayBuilder().setContent(`## ${title}\n${subtitle}`);
  if (thumbnail) {
    container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(header)
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail)));
  } else {
    container.addTextDisplayComponents(header);
  }
  return container.addSeparatorComponents(new SeparatorBuilder());
}

export function cardMessage(container: ContainerBuilder) {
  return { flags: MessageFlags.IsComponentsV2 as const, components: [container], allowedMentions: { parse: [] as [] } };
}
