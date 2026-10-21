import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const gerargift: BotCommand = {
  key: 'gerargift',
  data: new SlashCommandBuilder()
    .setName('gerargift')
    .setDescription('Gera um código de presente com RoxyCoins')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((opt) =>
      opt
        .setName('quantidade')
        .setDescription('Quantidade de RoxyCoins no gift')
        .setMinValue(1)
        .setRequired(true),
    )
    .addIntegerOption((opt) =>
      opt.setName('usos').setDescription('Número de usos permitidos (padrão: 1)').setMinValue(1),
    )
    .addStringOption((opt) =>
      opt.setName('codigo').setDescription('Código personalizado (opcional)').setMaxLength(30),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const amount = interaction.options.getInteger('quantidade', true);
    const maxUses = interaction.options.getInteger('usos') ?? 1;
    const customCode = interaction.options.getString('codigo');

    const giftData = await context.giftStore.createGift(
      interaction.guildId,
      amount,
      customCode ?? undefined,
      maxUses,
    );

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🎁 Código de Gift de RoxyCoins Criado')
      .setDescription(
        `**Código:** \`${giftData.code}\`\n` +
          `**Valor:** 🪙 **${giftData.amount.toLocaleString('pt-BR')} RoxyCoins**\n` +
          `**Máximo de Usos:** ${giftData.maxUses}\n\n` +
          `Qualquer membro pode resgatar usando \`/resgatargift ${giftData.code}\`.`,
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
