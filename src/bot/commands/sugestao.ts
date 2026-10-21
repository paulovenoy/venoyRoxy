import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const sugestao: BotCommand = {
  key: 'sugestao',
  data: new SlashCommandBuilder()
    .setName('sugestao')
    .setDescription('Envia uma sugestão para a comunidade')
    .addStringOption((option) =>
      option
        .setName('texto')
        .setDescription('Sua sugestão ou ideia')
        .setMaxLength(2000)
        .setRequired(true),
    )
    .setContexts(InteractionContextType.Guild),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const settings = context.store.get(interaction.guildId);

    if (!settings.suggestionsChannelId) {
      await interaction.editReply({
        content: '❌ O canal de sugestões ainda não foi configurado no servidor.',
      });
      return;
    }

    const channel = await interaction.guild.channels
      .fetch(settings.suggestionsChannelId)
      .catch(() => null);

    if (!channel || !channel.isTextBased() || !('send' in channel)) {
      await interaction.editReply({
        content: '❌ O canal de sugestões configurado é inválido ou inacessível.',
      });
      return;
    }

    const sugestaoTexto = interaction.options.getString('texto', true);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setAuthor({
        name: `Sugestão de ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL(),
      })
      .setDescription(sugestaoTexto)
      .setFooter({ text: 'Utilize as reações abaixo para votar!' })
      .setTimestamp();

    const msg = await channel.send({ embeds: [embed] });
    await msg.react('👍').catch(() => undefined);
    await msg.react('👎').catch(() => undefined);

    await interaction.editReply({
      content: `✅ Sua sugestão foi enviada com sucesso em ${channel}!`,
    });
  },
};
