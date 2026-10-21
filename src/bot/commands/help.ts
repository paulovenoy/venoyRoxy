import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { BotCommand, CommandKey } from '../../types.js';

export const helpCommand: BotCommand = {
  key: 'ajuda',
  data: new SlashCommandBuilder()
    .setName('ajuda')
    .setDescription('Exibe a lista de comandos disponíveis.'),
  async execute(interaction, context) {
    const settings = interaction.guildId
      ? context.store.get(interaction.guildId)
      : undefined;

    const sections: Array<{
      title: string;
      commands: Array<[string, string, CommandKey]>;
    }> = [
      {
        title: '⭐ Nível & Economia',
        commands: [
          ['`/rank`', 'Exibe seu nível, XP e cartão de progresso.', 'rank'],
          ['`/top`', 'Ranking dos membros mais ativos no servidor.', 'top'],
          ['`/daily`', 'Resgata suas RoxyCoins diárias.', 'daily'],
          ['`/saldo`', 'Consulta seu saldo em RoxyCoins.', 'saldo'],
          ['`/pay`', 'Transfere RoxyCoins para outro membro.', 'pay'],
          ['`/trabalhar`', 'Trabalha para receber RoxyCoins.', 'trabalhar'],
          ['`/roubar`', 'Tenta roubar RoxyCoins de um membro.', 'roubar'],
          ['`/coinflip`', 'Aposta suas RoxyCoins em cara ou coroa.', 'coinflip'],
          ['`/gerargift`', 'Gera um código de presente de RoxyCoins.', 'gerargift'],
          ['`/resgatargift`', 'Resgata um presente de RoxyCoins.', 'resgatargift'],
        ],
      },
      {
        title: '🎫 Central de Tickets & Suporte',
        commands: [
          ['`/ticket abrir`', 'Abre um novo ticket de suporte.', 'ticket'],
          ['`/ticket painel`', 'Envia o painel de suporte no canal.', 'ticket'],
          ['`/ticket call`', 'Cria uma call de voz privada no ticket.', 'ticket'],
          ['`/ticket add`', 'Adiciona um membro ao ticket.', 'ticket'],
          ['`/ticket remove`', 'Remove um membro do ticket.', 'ticket'],
          ['`/ticket fechar`', 'Encerra e deleta os canais do ticket.', 'ticket'],
          ['`/gerarkey`', 'Gera uma chave para atribuir cargo.', 'gerarkey'],
          ['`/resgatarkey`', 'Resgata uma chave para receber cargo.', 'resgatarkey'],
        ],
      },
      {
        title: '🛡️ Moderação & Administração',
        commands: [
          ['`/config`', 'Exibe o painel de configurações do servidor.', 'config'],
          ['`/ban`', 'Bane um membro do servidor.', 'ban'],
          ['`/kick`', 'Expulsa um membro do servidor.', 'kick'],
          ['`/castigo`', 'Silencia temporariamente um membro.', 'castigo'],
          ['`/descastigo`', 'Remove o silenciamento de um membro.', 'descastigo'],
          ['`/trancar`', 'Trancar canal de texto.', 'trancar'],
          ['`/destrancar`', 'Destrancar canal de texto.', 'destrancar'],
          ['`/lentidao`', 'Altera o modo lento do canal.', 'lentidao'],
          ['`/limpar`', 'Apaga mensagens recentes.', 'limpar'],
        ],
      },
      {
        title: '⚙️ Utilidades & Ferramentas',
        commands: [
          ['`/ping`', 'Mostra a latência do bot.', 'ping'],
          ['`/servidor`', 'Exibe informações detalhadas do servidor.', 'servidor'],
          ['`/usuario`', 'Exibe o perfil completo de um membro.', 'usuario'],
          ['`/embed`', 'Envia uma mensagem embed.', 'embed'],
          ['`/cleardm`', 'Limpa as mensagens do bot no privado.', 'cleardm'],
          ['`/dm`', 'Envia mensagem na DM de um usuário.', 'dm'],
          ['`/falar`', 'Faz o bot falar em um canal.', 'falar'],
          ['`/sugestao`', 'Envia uma ideia para o servidor.', 'sugestao'],
          ['`/anunciar`', 'Publica um anúncio oficial.', 'anunciar'],
        ],
      },
      {
        title: '🎲 Diversão & Interação',
        commands: [
          ['`/ship`', 'Calcula a afinidade/amor entre duas pessoas.', 'ship'],
          ['`/enquete`', 'Cria uma enquete interativa com botões.', 'enquete'],
          ['`/abracar`', 'Dê um abraço quentinho em alguém.', 'abracar'],
          ['`/beijar`', 'Dê um beijo fofo em alguém.', 'beijar'],
          ['`/8ball`', 'A bola 8 mágica responde.', '8ball'],
          ['`/avatar`', 'Mostra o avatar de um membro.', 'avatar'],
          ['`/sorteio`', 'Cria um sorteio no canal.', 'sorteio'],
        ],
      },
    ];

    const fields = sections.map((section) => {
      const description = section.commands
        .filter(([, , key]) => settings?.commands[key] ?? true)
        .map(([name, desc]) => `${name} — ${desc}`)
        .join('\n');
      return { name: section.title, value: description || '*Nenhum comando habilitado.*' };
    });

    const embed = new EmbedBuilder()
      .setColor(settings?.defaultEmbedColor ?? '#9CDF05')
      .setTitle('📖 Central de Ajuda — Roxy Assistente')
      .addFields(fields)
      .setFooter({ text: 'As configurações podem ser alteradas no dashboard web ou via /config.' });

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};

