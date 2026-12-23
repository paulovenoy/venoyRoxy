import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { commands } from './index.js';
import type { BotCommand, CommandKey } from '../../types.js';

const sections: Array<{ name: string; keys: CommandKey[] }> = [
  { name: 'Roxy e perfis', keys: ['ajuda', 'painel', 'ping', 'status', 'roblox', 'avatar', 'usuario', 'servidor'] },
  { name: 'Suporte e comunidade', keys: ['suporte', 'ticket', 'sugestao', 'enquete', 'sorteio', 'anunciar', 'embed', 'template', 'falar', 'dm', 'cleardm'] },
  { name: 'Níveis e RoxyCoins', keys: ['rank', 'top', 'daily', 'saldo', 'pay', 'trabalhar', 'roubar', 'coinflip', 'gerargift', 'resgatargift'] },
  { name: 'Moderação e cargos', keys: ['config', 'ban', 'kick', 'castigo', 'descastigo', 'trancar', 'destrancar', 'lentidao', 'limpar', 'gerarkey', 'resgatarkey'] },
  { name: 'Diversão', keys: ['ship', 'abracar', 'beijar', '8ball'] },
];

export const helpCommand: BotCommand = {
  key: 'ajuda',
  inDirectMessages: true,
  data: new SlashCommandBuilder().setName('ajuda').setDescription('Lista os comandos disponíveis aqui.'),
  async execute(interaction, { store }) {
    const settings = interaction.guildId ? store.get(interaction.guildId) : undefined;
    const available = new Map(commands.filter((command) =>
      interaction.inGuild() ? (settings?.commands[command.key] ?? true) : command.inDirectMessages,
    ).map((command) => [command.key, command.data.toJSON()]));

    const embed = new EmbedBuilder().setColor(settings?.defaultEmbedColor ?? '#9CDF05')
      .setTitle('Central de ajuda da Roxy');
    for (const section of sections) {
      const entries = section.keys.flatMap((key) => {
        const command = available.get(key);
        return command ? [`**/${command.name}** — ${command.description}`] : [];
      });
      let field: string[] = [];
      for (const entry of entries) {
        if ([...field, entry].join('\n').length > 1024) {
          embed.addFields({ name: section.name, value: field.join('\n') });
          field = [];
        }
        field.push(entry);
      }
      if (field.length) embed.addFields({ name: section.name, value: field.join('\n') });
    }

    await interaction.reply({
      embeds: [embed],
      ...(interaction.inGuild() ? { flags: MessageFlags.Ephemeral } : {}),
    });
  },
};
