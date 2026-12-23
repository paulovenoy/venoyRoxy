import { commandKeys, type GuildSettings } from '../types.js';
import { roxyEmbedColor } from '../lib/brand.js';
import { defaultXpRoles } from './xp-ranks.js';

export function createDefaultSettings(guildId: string): GuildSettings {
  return {
    guildId,
    welcome: {
      enabled: false,
      channelId: '',
      message: 'Bem-vindo(a), {user}, ao servidor **{server}**! Agora somos **{count}** membros.',
      imageUrl: '',
      thumbnailUrl: '',
    },
    logs: {
      enabled: false,
      channelId: '',
    },
    autoRoleId: '',
    defaultEmbedColor: roxyEmbedColor,
    xpRoles: defaultXpRoles(),
    antiInvite: false,
    suggestionsChannelId: '',
    announcementChannelId: '',
    pixKey: '',
    levelSystem: {
      enabled: true,
      announceChannelId: '',
      levelUpMessage: '🎉 Parabéns {user}! Você subiu para o **Nível {level}**! 🚀',
      imageUrl: '',
      thumbnailUrl: '',
    },
    ticket: {
      enabled: false,
      categoryId: '',
      supportRoleId: '',
      logsChannelId: '',
      feedbackChannelId: '',
      type: 'buttons',
      aiEnabled: true,
      defaultMessages: [
        'Olá! Em que posso ajudá-lo? Um membro da equipe responderá em breve.',
        'Estamos verificando sua solicitação, aguarde um momento.',
        'Seu problema foi resolvido? Se sim, podemos fechar este ticket.',
      ],
      scheduleEnabled: false,
      startHour: 8,
      endHour: 22,
      outOfHoursMessage: '⚠️ Nosso horário de atendimento é das 08:00 às 22:00. Sua mensagem foi registrada e responderemos assim que estivermos online!',
      dropdownOptions: [
        { label: '❓ Suporte Geral', value: 'Suporte Geral', description: 'Dúvidas e ajuda geral no servidor', emoji: '❓' },
        { label: '🛒 Compras & Vendas', value: 'Compras & Vendas', description: 'Dúvidas sobre produtos, VIP e pagamentos', emoji: '🛒' },
        { label: '🐛 Bug ou Erro', value: 'Bug ou Erro', description: 'Reportar falhas técnicas ou bugs', emoji: '🐛' },
        { label: '💼 Outros Assuntos', value: 'Outros Assuntos', description: 'Assuntos não listados', emoji: '💼' },
      ],
      imageUrl: '',
      thumbnailUrl: '',
      ratingImageUrl: '',
      ratingThumbnailUrl: '',
    },
    commands: Object.fromEntries(commandKeys.map((key) => [key, true])) as GuildSettings['commands'],
    updatedAt: new Date().toISOString(),
  };
}

