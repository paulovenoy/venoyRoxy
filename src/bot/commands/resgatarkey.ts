import {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
} from 'discord.js';
import type { BotCommand } from '../../types.js';

export const resgatarkey: BotCommand = {
  key: 'resgatarkey',
  data: new SlashCommandBuilder()
    .setName('resgatarkey')
    .setDescription('Resgata uma chave para receber um cargo no servidor')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) =>
      option.setName('codigo').setDescription('Código da chave').setRequired(true),
    ),
  async execute(interaction, context) {
    if (!interaction.guildId || !interaction.guild) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const code = interaction.options.getString('codigo', true);
    const keyData = context.keyStore.findByCode(interaction.guildId, code);

    if (!keyData) {
      await interaction.editReply({ content: '❌ Chave de ativação inválida ou não encontrada.' });
      return;
    }

    if (keyData.maxUses > 0 && keyData.usedCount >= keyData.maxUses) {
      await interaction.editReply({ content: '❌ Esta chave já atingiu o limite máximo de resgates.' });
      return;
    }

    if (keyData.usedBy.includes(interaction.user.id)) {
      await interaction.editReply({ content: '❌ Você já resgatou esta chave anteriormente.' });
      return;
    }

    const role = await interaction.guild.roles.fetch(keyData.roleId).catch(() => null);
    if (!role) {
      await interaction.editReply({ content: '❌ O cargo vinculado a esta chave não existe mais.' });
      return;
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member) {
      await interaction.editReply({ content: '❌ Membro não encontrado no servidor.' });
      return;
    }

    const success = await context.keyStore.redeemKey(keyData.id, interaction.user.id);
    if (!success) {
      await interaction.editReply({ content: '❌ Não foi possível resgatar a chave.' });
      return;
    }

    await member.roles.add(role, 'Key ativada via /resgatarkey').catch(() => undefined);

    const settings = context.store.get(interaction.guildId);

    const embed = new EmbedBuilder()
      .setColor(settings.defaultEmbedColor)
      .setTitle('🎉 Chave Ativada com Sucesso!')
      .setDescription(`Você ativou a chave \`${keyData.code}\` e recebeu o cargo ${role}!`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },
};
