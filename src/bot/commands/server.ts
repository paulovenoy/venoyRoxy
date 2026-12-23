import { ChannelType, MediaGalleryBuilder, SlashCommandBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';
import { cardMessage, cardText, numberPt, roxyCard } from '../cards.js';

const verification = ['Nenhuma', 'Baixa', 'Média', 'Alta', 'Muito alta'];

export const serverCommand: BotCommand = {
  key: 'servidor',
  data: new SlashCommandBuilder().setName('servidor').setDescription('Mostra membros, canais e informações deste servidor.'),
  async execute(interaction, { store }) {
    if (!interaction.guild) return;
    await interaction.deferReply();
    const guild = interaction.guild;
    const found = await guild.channels.fetch().catch(() => guild.channels.cache);
    const channels = Array.from(found.values());
    const textChannels = channels.filter((channel) => channel && !channel.isVoiceBased() && channel.isTextBased()).length;
    const voiceChannels = channels.filter((channel) => channel?.isVoiceBased()).length;
    const categories = channels.filter((channel) => channel?.type === ChannelType.GuildCategory).length;
    const card = roxyCard(store.get(guild.id).defaultEmbedColor, cardText(guild.name),
      `Servidor Discord · criado <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, guild.iconURL({ size: 256 }) ?? undefined);
    card.addTextDisplayComponents(
      (text) => text.setContent([
        `**${numberPt.format(guild.memberCount)}** membros · **${numberPt.format(guild.roles.cache.size - 1)}** cargos`,
        `**${textChannels}** canais de texto · **${voiceChannels}** de voz · **${categories}** categorias`,
        `**Nível de boost** ${guild.premiumTier} · **Verificação** ${verification[guild.verificationLevel] ?? 'Indisponível'}`,
      ].join('\n')),
      (text) => text.setContent(`**Responsável** <@${guild.ownerId}> · **ID** \`${guild.id}\``),
    );
    const banner = guild.bannerURL({ size: 1024 });
    if (banner) card.addMediaGalleryComponents(new MediaGalleryBuilder().addItems((item) => item.setURL(banner).setDescription('Banner do servidor')));
    await interaction.editReply(cardMessage(card));
  },
};
