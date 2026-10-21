import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const gerarkey: BotCommand = {
  key: 'gerarkey',
  data: new SlashCommandBuilder()
    .setName('gerarkey')
    .setDescription('Gera uma chave de ativação para um cargo')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(InteractionContextType.Guild)
    .addRoleOption((option) =>
      option.setName('cargo').setDescription('Cargo atribuído pela key').setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('usos')
        .setDescription('Número de usos permitidos (padrão: 1)')
        .setMinValue(1),
    )
    .addStringOption((option) =>
      option.setName('codigo').setDescription('Código personalizado (opcional)').setMaxLength(30),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const role = interaction.options.getRole('cargo', true);
    const maxUses = interaction.options.getInteger('usos') ?? 1;
    const customCode = interaction.options.getString('codigo');

    const keyData = await context.keyStore.createKey(
      interaction.guildId,
      role.id,
      customCode ?? undefined,
      maxUses,
    );

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🔑 Chave de Ativação Criada')
      .setDescription(
        `**Código:** \`${keyData.code}\`\n` +
          `**Cargo Atribuído:** ${role}\n` +
          `**Máximo de Usos:** ${keyData.maxUses}\n\n` +
          `O usuário pode resgatar no servidor digitando \`/resgatarkey ${keyData.code}\`.`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
