import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const cleardm: BotCommand = {
  key: 'cleardm',
  data: new SlashCommandBuilder()
    .setName('cleardm')
    .setDescription('Apaga as mensagens enviadas pelo bot no seu privado (DM)'),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const dmChannel = await interaction.user.createDM();
      const messages = await dmChannel.messages.fetch({ limit: 100 }).catch(() => null);

      if (!messages || messages.size === 0) {
        await interaction.editReply({ content: 'Nenhuma mensagem recente encontrada nas suas DMs.' });
        return;
      }

      const botMessages = messages.filter((m) => m.author.id === interaction.client.user.id);
      let count = 0;

      for (const msg of botMessages.values()) {
        await msg.delete().catch(() => undefined);
        count++;
      }

      await interaction.editReply({ content: `🧹 Foram apagadas **${count}** mensagens do bot no seu privado.` });
    } catch {
      await interaction.editReply({ content: '❌ Não foi possível acessar suas mensagens diretas.' });
    }
  },
};
