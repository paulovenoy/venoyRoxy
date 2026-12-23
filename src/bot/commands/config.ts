import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';
import type { BotCommand, CommandKey, GuildSettings } from '../../types.js';
import { commandKeys } from '../../types.js';

export function buildConfigEmbed(guildName: string, settings: GuildSettings): EmbedBuilder {
  const welcomeStatus = settings.welcome.enabled
    ? `✅ Ativo (${settings.welcome.channelId ? `<#${settings.welcome.channelId}>` : 'Sem canal'})`
    : '❌ Inativo';
  const logsStatus = settings.logs.enabled
    ? `✅ Ativo (${settings.logs.channelId ? `<#${settings.logs.channelId}>` : 'Sem canal'})`
    : '❌ Inativo';
  const ticketStatus = settings.ticket.enabled
    ? `✅ Ativo (${settings.ticket.supportRoleId ? `<@&${settings.ticket.supportRoleId}>` : 'Sem cargo definido'})`
    : '❌ Inativo';

  return new EmbedBuilder()
    .setColor(settings.defaultEmbedColor)
    .setTitle(`⚡ Painel de Configurações — ${guildName}`)
    .setDescription(
      `Altere as configurações do servidor diretamente pelos subcomandos ou pelo Dashboard Web!\n` +
        `*Todas as alterações são sincronizadas em tempo real.*`,
    )
    .addFields(
      { name: '👋 Boas-vindas', value: welcomeStatus, inline: true },
      { name: '📜 Logs', value: logsStatus, inline: true },
      { name: '🎫 Tickets', value: ticketStatus, inline: true },
      { name: '🛡️ Anti-Invite', value: settings.antiInvite ? '✅ Ativo' : '❌ Inativo', inline: true },
      { name: '🎭 Cargo Auto', value: settings.autoRoleId ? `<@&${settings.autoRoleId}>` : 'Nenhum', inline: true },
      { name: '📱 Chave PIX', value: settings.pixKey ? `\`${settings.pixKey}\`` : 'Não configurada', inline: true },
      { name: '🎨 Cor Padrão', value: `\`${settings.defaultEmbedColor}\``, inline: true },
    )
    .setFooter({ text: 'Sincronizado com o Dashboard Web' })
    .setTimestamp();
}

export const config: BotCommand = {
  key: 'config',
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Painel e comandos de configuração do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((sub) =>
      sub.setName('painel').setDescription('Exibe o painel completo de configurações do servidor'),
    )
    .addSubcommand((sub) =>
      sub
        .setName('boas-vindas')
        .setDescription('Configura o módulo de boas-vindas')
        .addBooleanOption((opt) => opt.setName('ativar').setDescription('Ativar mensagem de boas-vindas'))
        .addChannelOption((opt) => opt.setName('canal').setDescription('Canal de boas-vindas'))
        .addStringOption((opt) => opt.setName('mensagem').setDescription('Mensagem ({user}, {server}, {count})')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('logs')
        .setDescription('Configura o canal de logs do servidor')
        .addBooleanOption((opt) => opt.setName('ativar').setDescription('Ativar canal de logs'))
        .addChannelOption((opt) => opt.setName('canal').setDescription('Canal de logs')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('anti-invite')
        .setDescription('Ativa ou desativa o Anti-Invite')
        .addBooleanOption((opt) => opt.setName('ativar').setDescription('Ativar Anti-Invite').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('cargo-auto')
        .setDescription('Define o cargo automático de novos membros')
        .addRoleOption((opt) => opt.setName('cargo').setDescription('Cargo atribuído na entrada')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('pix')
        .setDescription('Define a chave PIX do servidor')
        .addStringOption((opt) => opt.setName('chave').setDescription('Chave PIX').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('cor')
        .setDescription('Define a cor padrão dos cartões (ex: #242429)')
        .addStringOption((opt) => opt.setName('hex').setDescription('Código hexadecimal (ex: #242429)').setRequired(true)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('ticket')
        .setDescription('Configura o sistema de tickets')
        .addBooleanOption((opt) => opt.setName('ativar').setDescription('Ativar sistema de tickets'))
        .addRoleOption((opt) => opt.setName('cargo_suporte').setDescription('Cargo da equipe de suporte'))
        .addChannelOption((opt) => opt.setName('canal_logs').setDescription('Canal de logs dos tickets'))
        .addStringOption((opt) => opt.setName('categoria_id').setDescription('ID da categoria dos tickets')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('comando')
        .setDescription('Ativa ou desativa um comando no servidor')
        .addStringOption((opt) => opt.setName('nome').setDescription('Nome do comando').setRequired(true).setAutocomplete(true))
        .addBooleanOption((opt) => opt.setName('ativar').setDescription('Ativar comando').setRequired(true)),
    ),

  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const subcommand = interaction.options.getSubcommand();
    const guildId = interaction.guildId;
    const settings = context.store.get(guildId);

    if (subcommand === 'painel') {
      const embed = buildConfigEmbed(interaction.guild.name, settings);
      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (subcommand === 'boas-vindas') {
      const ativar = interaction.options.getBoolean('ativar');
      const canal = interaction.options.getChannel('canal');
      const mensagem = interaction.options.getString('mensagem');

      await context.store.update(guildId, (curr) => ({
        ...curr,
        welcome: {
          enabled: ativar ?? curr.welcome.enabled,
          channelId: canal ? canal.id : curr.welcome.channelId,
          message: mensagem ?? curr.welcome.message,
        },
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: '✅ Configurações de **Boas-vindas** atualizadas!', embeds: [embed] });
      return;
    }

    if (subcommand === 'logs') {
      const ativar = interaction.options.getBoolean('ativar');
      const canal = interaction.options.getChannel('canal');

      await context.store.update(guildId, (curr) => ({
        ...curr,
        logs: {
          enabled: ativar ?? curr.logs.enabled,
          channelId: canal ? canal.id : curr.logs.channelId,
        },
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: '✅ Configurações de **Logs** atualizadas!', embeds: [embed] });
      return;
    }

    if (subcommand === 'anti-invite') {
      const ativar = interaction.options.getBoolean('ativar', true);

      await context.store.update(guildId, (curr) => ({
        ...curr,
        antiInvite: ativar,
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: `✅ **Anti-Invite** ${ativar ? 'ativado' : 'desativado'}!`, embeds: [embed] });
      return;
    }

    if (subcommand === 'cargo-auto') {
      const role = interaction.options.getRole('cargo');

      await context.store.update(guildId, (curr) => ({
        ...curr,
        autoRoleId: role ? role.id : '',
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: `✅ **Cargo Automático** atualizado!`, embeds: [embed] });
      return;
    }

    if (subcommand === 'pix') {
      const chave = interaction.options.getString('chave', true);

      await context.store.update(guildId, (curr) => ({
        ...curr,
        pixKey: chave,
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: `✅ **Chave PIX** atualizada!`, embeds: [embed] });
      return;
    }

    if (subcommand === 'cor') {
      const hex = interaction.options.getString('hex', true);
      if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
        await interaction.editReply({ content: '❌ Use uma cor hexadecimal, por exemplo `#242429`.' });
        return;
      }

      await context.store.update(guildId, (curr) => ({
        ...curr,
        defaultEmbedColor: hex.toUpperCase() as `#${string}`,
        embedColorCustomized: true,
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: `✅ **Cor Padrão** alterada para \`${hex.toUpperCase()}\`!`, embeds: [embed] });
      return;
    }

    if (subcommand === 'ticket') {
      const ativar = interaction.options.getBoolean('ativar');
      const role = interaction.options.getRole('cargo_suporte');
      const channel = interaction.options.getChannel('canal_logs');
      const catId = interaction.options.getString('categoria_id');

      await context.store.update(guildId, (curr) => ({
        ...curr,
        ticket: {
          ...curr.ticket,
          enabled: ativar ?? curr.ticket.enabled,
          supportRoleId: role ? role.id : curr.ticket.supportRoleId,
          logsChannelId: channel ? channel.id : curr.ticket.logsChannelId,
          categoryId: catId ?? curr.ticket.categoryId,
        },
      }));

      const updated = context.store.get(guildId);
      const embed = buildConfigEmbed(interaction.guild.name, updated);
      await interaction.editReply({ content: '✅ Configurações de **Ticket** atualizadas!', embeds: [embed] });
      return;
    }

    if (subcommand === 'comando') {
      const nomeCmd = interaction.options.getString('nome', true).toLowerCase().replace('/', '');
      const ativar = interaction.options.getBoolean('ativar', true);

      if (!commandKeys.includes(nomeCmd as CommandKey)) {
        await interaction.editReply({ content: `❌ Comando \`/${nomeCmd}\` não encontrado.` });
        return;
      }

      await context.store.update(guildId, (curr) => ({
        ...curr,
        commands: {
          ...curr.commands,
          [nomeCmd]: ativar,
        },
      }));

      await interaction.editReply({ content: `✅ Comando \`/${nomeCmd}\` **${ativar ? 'habilitado' : 'desabilitado'}** no servidor!` });
    }
  },
};
