import { SlashCommandBuilder, EmbedBuilder, InteractionContextType } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const serverCommand: BotCommand = {
  key: 'servidor',
  data: new SlashCommandBuilder()
    .setName('servidor')
    .setDescription('Exibe informações completas e detalhadas sobre o servidor')
    .setContexts(InteractionContextType.Guild),
  async execute(interaction, context) {
    if (!interaction.guild) return;

    await interaction.deferReply();

    const guild = await interaction.guild.fetch();
    const owner = await guild.fetchOwner().catch(() => null);
    const channels = await guild.channels.fetch();
    const textCount = channels.filter((c) => c && c.isTextBased()).size;
    const voiceCount = channels.filter((c) => c && c.isVoiceBased()).size;
    const categoryCount = channels.filter((c) => c && c.type === 4).size;
    const settings = context.store.get(guild.id);

    const createdAt = `<t:${Math.floor(guild.createdTimestamp / 1000)}:F> (<t:${Math.floor(guild.createdTimestamp / 1000)}:R>)`;

    const verificationLevels = [
      'Nenhuma',
      'Baixa (E-mail verificado)',
      'Média (Registrado há > 5 min)',
      'Alta (Membro no servidor há > 10 min)',
      'Muito Alta (Telefone verificado)',
    ];

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle(`🏰 Informações do Servidor — ${guild.name}`)
      .setThumbnail(guild.iconURL({ size: 512 }) ?? null)
      .addFields(
        { name: '🆔 ID do Servidor', value: `\`${guild.id}\``, inline: true },
        { name: '👑 Posse do Servidor', value: owner ? `${owner.user.tag} (<@${owner.id}>)` : 'Desconhecido', inline: true },
        { name: '📅 Criado em', value: createdAt, inline: false },
        { name: '👥 Membros', value: `**${guild.memberCount.toLocaleString('pt-BR')}** membros`, inline: true },
        { name: '💬 Canais', value: `💬 **${textCount}** texto | 🔊 **${voiceCount}** voz | 📂 **${categoryCount}** categorias`, inline: true },
        { name: '🎭 Cargos', value: `**${guild.roles.cache.size}** cargos`, inline: true },
        { name: '🚀 Impulsos (Boosts)', value: `Nível **${guild.premiumTier}** (${guild.premiumSubscriptionCount ?? 0} impulsos)`, inline: true },
        { name: '🛡️ Verificação', value: verificationLevels[guild.verificationLevel] ?? 'Padrão', inline: true },
        { name: '😀 Emojis & Figurinhas', value: `😀 **${guild.emojis.cache.size}** emojis | 🎨 **${guild.stickers.cache.size}** figurinhas`, inline: true },
      )
      .setFooter({ text: `Requisitado por ${interaction.user.tag}` })
      .setTimestamp();

    if (guild.bannerURL()) {
      embed.setImage(guild.bannerURL({ size: 1024 })!);
    }

    await interaction.editReply({ embeds: [embed] });
  },
};
