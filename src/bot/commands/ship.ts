import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

function getLovePercentage(id1: string, id2: string): number {
  const combined = [id1, id2].sort().join(':');
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 101;
}

function getLoveComment(percentage: number): string {
  if (percentage === 100) return '💖 **ALMAS GÊMEAS PERFEITAS!** Casamento marcado para o próximo fim de semana!';
  if (percentage >= 85) return '🔥 **MUITO AMOR NO AR!** O amor está queimando intensamente!';
  if (percentage >= 70) return '😍 **Afinidade Incrível!** Uma combinação com muito futuro!';
  if (percentage >= 50) return '😊 **Dá um bom casal!** Com um pouco de esforço vai pra frente.';
  if (percentage >= 30) return '😐 **Amigos talvez?** A química não é lá essas coisas...';
  if (percentage >= 10) return '🥶 **Clima Frio...** É melhor continuarem apenas como conhecidos.';
  return '💔 **DESASTRE TOTAL!** Nem água e óleo se repelem tanto!';
}

function getLoveBar(percentage: number): string {
  const filled = Math.round(percentage / 10);
  const empty = 10 - filled;
  return '❤️'.repeat(filled) + '🖤'.repeat(empty);
}

export const ship: BotCommand = {
  key: 'ship',
  data: new SlashCommandBuilder()
    .setName('ship')
    .setDescription('Calcula a compatibilidade de amor/ship entre duas pessoas')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
      option.setName('primeiro').setDescription('Primeira pessoa').setRequired(true),
    )
    .addUserOption((option) =>
      option.setName('segundo').setDescription('Segunda pessoa (deixe em branco para você)').setRequired(false),
    ),

  async execute(interaction, context) {
    const { guild, user } = interaction;
    if (!guild) return;

    await interaction.deferReply();

    const firstUser = interaction.options.getUser('primeiro', true);
    const secondUser = interaction.options.getUser('segundo') ?? user;

    const percentage = getLovePercentage(firstUser.id, secondUser.id);
    const comment = getLoveComment(percentage);
    const loveBar = getLoveBar(percentage);

    const guildSettings = context.store.get(guild.id);
    const defaultColor = guildSettings.defaultEmbedColor;

    const shipName =
      firstUser.username.slice(0, Math.ceil(firstUser.username.length / 2)) +
      secondUser.username.slice(Math.floor(secondUser.username.length / 2));

    const embed = new EmbedBuilder()
      .setColor(percentage >= 50 ? '#FF69B4' : defaultColor)
      .setTitle(`💘 Calculadora do Amor — ${shipName}`)
      .setDescription(
        `**${firstUser.username}** 💞 **${secondUser.username}**\n\n` +
          `**Compatibilidade:** **${percentage}%**\n` +
          `${loveBar}\n\n` +
          `${comment}`,
      )
      .setThumbnail('https://cdn.discordapp.com/emojis/843806282862592030.png')
      .setFooter({ text: 'O amor está no ar na Roxy!' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
