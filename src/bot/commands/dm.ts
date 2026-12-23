import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  InteractionContextType,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const dm: BotCommand = {
  key: 'dm',
  data: new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Envia uma mensagem direta para um usuário.')
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addUserOption((option) =>
      option.setName('usuario').setDescription('Usuário para enviar a mensagem.').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('mensagem').setDescription('Mensagem a ser enviada.').setMaxLength(2000).setRequired(true),
    ),
  async execute(interaction, context) {
    const guild = interaction.guild;
    if (!guild) return;

    const settings = context.store.get(guild.id);
    const targetUser = interaction.options.getUser('usuario', true);
    const messageContent = interaction.options.getString('mensagem', true);

    const iconUrl = guild.iconURL();
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setDescription(messageContent)
      .setFooter(iconUrl
        ? { text: `Mensagem do servidor: ${guild.name}`, iconURL: iconUrl }
        : { text: `Mensagem do servidor: ${guild.name}` });

    try {
      await targetUser.send({ embeds: [embed], allowedMentions: { parse: [] } });
      await interaction.editReply({
        content: `✅ Mensagem enviada com sucesso para ${targetUser}.`,
      });
    } catch {
      await interaction.editReply({
        content: `❌ Não foi possível enviar a mensagem para ${targetUser}. As DMs do usuário podem estar desativadas.`,
      });
    }
  },
};
