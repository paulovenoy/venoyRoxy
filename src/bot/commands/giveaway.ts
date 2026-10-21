import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const sorteio: BotCommand = {
  key: 'sorteio',
  data: new SlashCommandBuilder()
    .setName('sorteio')
    .setDescription('Cria um sorteio no servidor')
    .addStringOption((option) =>
      option.setName('premio').setDescription('O prêmio do sorteio').setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('duracao')
        .setDescription('Duração em minutos')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(1440),
    )
    .addChannelOption((option) =>
      option
        .setName('canal')
        .setDescription('Canal onde o sorteio será enviado')
        .addChannelTypes(ChannelType.GuildText),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild),
  async execute(interaction, context) {
    if (!interaction.inCachedGuild()) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const premio = interaction.options.getString('premio', true);
    const duracao = interaction.options.getInteger('duracao', true);
    const targetChannel = interaction.options.getChannel('canal');
    const canal = (targetChannel as TextChannel | null) || (interaction.channel as TextChannel | null);

    if (!canal || !canal.isTextBased()) {
      await interaction.editReply({ content: 'Canal inválido para o sorteio.' });
      return;
    }

    const settings = context.store.get(interaction.guildId);
    const color = settings.defaultEmbedColor;

    const endTime = new Date(Date.now() + duracao * 60 * 1000);
    const timestamp = Math.floor(endTime.getTime() / 1000);

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle('🎉 SORTEIO 🎉')
      .setDescription(
        `**Prêmio:** ${premio}\n**Termina em:** <t:${timestamp}:R>\n**Hospedado por:** ${interaction.user}`,
      )
      .setFooter({ text: 'Reaja com 🎉 para participar!' });

    const message = await canal.send({ embeds: [embed] });
    await message.react('🎉').catch(() => undefined);

    await interaction.editReply({ content: `✅ Sorteio criado com sucesso em ${canal}!` });

    setTimeout(async () => {
      try {
        const fetchedMessage = await canal.messages.fetch(message.id).catch(() => null);
        if (!fetchedMessage) return;

        const reaction = fetchedMessage.reactions.cache.get('🎉');
        if (!reaction) return;

        const users = await reaction.users.fetch().catch(() => null);
        if (!users) return;

        const validUsers = users.filter((u) => !u.bot);

        if (validUsers.size === 0) {
          const failEmbed = new EmbedBuilder()
            .setColor(color)
            .setTitle('🎉 Sorteio Cancelado')
            .setDescription(`Não houve participantes suficientes para sortear: **${premio}**`);
          await canal.send({ embeds: [failEmbed] }).catch(() => undefined);
          return;
        }

        const winner = validUsers.random();

        const winEmbed = new EmbedBuilder()
          .setColor(color)
          .setTitle('🎉 Sorteio Finalizado 🎉')
          .setDescription(
            `**Prêmio:** ${premio}\n**Vencedor:** ${winner}\n**Hospedado por:** ${interaction.user}`,
          );

        await canal.send({
          content: `Parabéns ${winner}! Você ganhou **${premio}**!`,
          embeds: [winEmbed],
        }).catch(() => undefined);
      } catch (error) {
        console.error('Erro ao finalizar sorteio:', error);
      }
    }, duracao * 60 * 1000);
  },
};
