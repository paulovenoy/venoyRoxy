import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../../types.js';

const respostas = [
  'Com certeza!', 'Não conte com isso.', 'As estrelas dizem que sim.', 'Melhor não te contar...',
  'Definitivamente sim.', 'Muito duvidoso.', 'Sim, em breve.', 'Não, de jeito nenhum.',
  'Talvez em outra vida.', 'Claro que sim!', 'Pergunte novamente depois.', 'Sem dúvida.',
  'As chances não são boas.', 'Pode apostar que sim!', 'Não nessa encarnação.', 'Tudo aponta que sim.',
  'Eu não apostaria nisso.', 'Obviamente!', 'Nem pensar!', 'Os astros estão confusos, tente depois.',
];

export const eightball: BotCommand = {
  key: '8ball',
  data: new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Faça uma pergunta e a bola 8 mágica responderá.')
    .addStringOption((option) =>
      option.setName('pergunta').setDescription('A pergunta que você deseja fazer.').setRequired(true),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId) return;

    const pergunta = interaction.options.getString('pergunta', true);
    const settings = context.store.get(interaction.guildId);

    const resposta = respostas[Math.floor(Math.random() * respostas.length)]!;

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🎱 Bola 8 Mágica')
      .addFields(
        { name: 'Pergunta', value: pergunta },
        { name: 'Resposta', value: resposta },
      );

    await interaction.reply({ embeds: [embed] });
  },
};
