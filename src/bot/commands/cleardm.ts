import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import type { BotCommand } from '../../types.js';

export const cleardm: BotCommand = {
  key: 'cleardm',
  inDirectMessages: true,
  data: new SlashCommandBuilder()
    .setName('cleardm')
    .setDescription('Apaga as mensagens enviadas pelo bot no seu privado (DM)'),
  async execute(interaction) {
    await interaction.deferReply(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {});

    try {
      const dmChannel = await interaction.user.createDM();
      const messages = await dmChannel.messages.fetch({ limit: 100 });

      if (messages.size === 0) {
        await interaction.editReply({ content: 'Nenhuma mensagem recente encontrada nas suas DMs.' });
        return;
      }

      const botMessages = messages.filter((m) => m.author.id === interaction.client.user.id && m.interactionMetadata?.id !== interaction.id);
      let count = 0;

      for (const msg of botMessages.values()) {
        const deleted = await msg.delete().then(() => true, () => false);
        if (deleted) count++;
      }

      await interaction.editReply({ content: `🧹 Foram apagadas **${count}** mensagens do bot no seu privado.` });
    } catch {
      await interaction.editReply({ content: '❌ Não foi possível acessar suas mensagens diretas.' });
    }
  },
};
