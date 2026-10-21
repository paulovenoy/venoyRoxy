import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  InteractionContextType,
  TextChannel,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const enquete: BotCommand = {
  key: 'enquete',
  data: new SlashCommandBuilder()
    .setName('enquete')
    .setDescription('Cria uma enquete interativa com botões de votação')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) =>
      option.setName('pergunta').setDescription('Pergunta ou tema da enquete').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('opcao1').setDescription('Primeira opção de resposta').setRequired(false),
    )
    .addStringOption((option) =>
      option.setName('opcao2').setDescription('Segunda opção de resposta').setRequired(false),
    ),

  async execute(interaction, context) {
    const { guild, user } = interaction;
    if (!guild) return;

    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.reply({
        content: '❌ Você precisa de permissão de Gerenciar Mensagens para criar uma enquete.',
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply();

    const pergunta = interaction.options.getString('pergunta', true);
    const op1 = interaction.options.getString('opcao1') ?? 'Sim 👍';
    const op2 = interaction.options.getString('opcao2') ?? 'Não 👎';

    const guildSettings = context.store.get(guild.id);
    const defaultColor = guildSettings.defaultEmbedColor;

    const pollEmbed = new EmbedBuilder()
      .setColor(defaultColor)
      .setTitle(`📊 Enquete: ${pergunta}`)
      .setDescription(
        `**1.** ${op1}\n` +
          `**2.** ${op2}\n\n` +
          `*Clique nos botões abaixo para registrar seu voto!*`,
      )
      .setFooter({ text: `Enquete criada por ${user.tag}` })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`poll_vote_1`)
        .setLabel(`1. ${op1.slice(0, 70)}`)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`poll_vote_2`)
        .setLabel(`2. ${op2.slice(0, 70)}`)
        .setStyle(ButtonStyle.Secondary),
    );

    await interaction.editReply({ embeds: [pollEmbed], components: [row] });
  },
};
