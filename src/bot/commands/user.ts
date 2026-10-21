import { SlashCommandBuilder, EmbedBuilder, InteractionContextType } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const userCommand: BotCommand = {
  key: 'usuario',
  data: new SlashCommandBuilder()
    .setName('usuario')
    .setDescription('Exibe informações completas e detalhadas sobre um usuário ou membro')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((opt) => opt.setName('usuario').setDescription('Membro a consultar (opcional)')),
  async execute(interaction, context) {
    if (!interaction.guild) return;

    await interaction.deferReply();

    const targetUser = interaction.options.getUser('usuario') ?? interaction.user;
    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    const settings = context.store.get(interaction.guild.id);

    const createdTime = `<t:${Math.floor(targetUser.createdTimestamp / 1000)}:F> (<t:${Math.floor(targetUser.createdTimestamp / 1000)}:R>)`;
    const joinedTime = member?.joinedTimestamp
      ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F> (<t:${Math.floor(member.joinedTimestamp / 1000)}:R>)`
      : 'Não registrado';

    const rolesList = member
      ? member.roles.cache
          .filter((r) => r.id !== interaction.guild!.id)
          .sort((a, b) => b.position - a.position)
          .map((r) => `${r}`)
          .slice(0, 15)
          .join(', ') || 'Nenhum cargo'
      : 'Nenhum';

    const balance = context.economyStore.getBalance(interaction.guild.id, targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(member?.displayHexColor !== '#000000' ? member?.displayHexColor ?? settings.defaultEmbedColor : settings.defaultEmbedColor)
      .setTitle(`👤 Perfil de Usuário — ${targetUser.username}`)
      .setThumbnail(targetUser.displayAvatarURL({ size: 512 }))
      .addFields(
        { name: '👤 Nome / Tag', value: `**${targetUser.tag}** (${targetUser})`, inline: true },
        { name: '🆔 ID do Usuário', value: `\`${targetUser.id}\``, inline: true },
        { name: '🤖 Tipo de Conta', value: targetUser.bot ? '🤖 Bot' : '👤 Usuário', inline: true },
        { name: '🪙 Saldo em RoxyCoins', value: `🪙 **${balance.toLocaleString('pt-BR')} RoxyCoins**`, inline: true },
        { name: '⭐ Cargo Mais Alto', value: member ? `${member.roles.highest}` : 'Nenhum', inline: true },
        { name: '🚀 Impulsionador', value: member?.premiumSince ? `Desde <t:${Math.floor(member.premiumSinceTimestamp! / 1000)}:R>` : 'Não', inline: true },
        { name: '📅 Conta Criada em', value: createdTime, inline: false },
        { name: '📥 Entrou no Servidor em', value: joinedTime, inline: false },
        { name: `🎭 Cargos (${member?.roles.cache.size ? member.roles.cache.size - 1 : 0})`, value: rolesList, inline: false },
      )
      .setFooter({ text: `Requisitado por ${interaction.user.tag}` })
      .setTimestamp();

    if (member?.avatar) {
      embed.setThumbnail(member.avatarURL({ size: 512 })!);
    }

    await interaction.editReply({ embeds: [embed] });
  },
};
