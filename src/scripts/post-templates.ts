import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  TextChannel,
} from 'discord.js';
import { env } from '../env.js';

interface TemplateButton {
  label: string;
  url?: string;
  style?: 'Link' | 'Primary' | 'Secondary' | 'Success' | 'Danger';
  emoji?: string;
  customId?: string;
}

interface TemplateField {
  name: string;
  value: string;
  inline?: boolean;
}

interface ChannelTemplate {
  key: string;
  channelId: string;
  channelName: string;
  embed: {
    title: string;
    description: string;
    color?: string;
    thumbnail?: string;
    image?: string;
    fields?: TemplateField[];
    footer?: {
      text: string;
      iconURL?: string;
    };
  };
  buttons?: TemplateButton[];
  ticketTrigger?: boolean;
}

interface TemplatesConfig {
  guildId: string;
  defaultColor: string;
  defaultThumbnail?: string;
  templates: ChannelTemplate[];
}

async function run() {
  const isDryRun = process.argv.includes('--dry-run');
  const shouldClear = process.argv.includes('--clear');
  const filterKey = process.argv.find((a) => a.startsWith('--key='))?.split('=')[1];
  const filterChannel = process.argv.find((a) => a.startsWith('--channel='))?.split('=')[1];

  console.log('🚀 Iniciando carregador de templates Venoy Studio & Store...');
  if (isDryRun) console.log('⚠️ [MODO TESTE - DRY RUN]: Nenhuma mensagem real será enviada.');
  if (shouldClear) console.log('🧹 [LIMPEZA ATIVA]: Mensagens anteriores do bot serão removidas dos canais.');

  const configPath = resolve('data/channel-templates.json');
  const rawConfig = readFileSync(configPath, 'utf-8');
  const config: TemplatesConfig = JSON.parse(rawConfig);

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
  });

  await client.login(env.DISCORD_TOKEN);
  console.log(`✅ Conectado como ${client.user?.tag}\n`);

  const oAuthGuild = await client.guilds.fetch(config.guildId).catch(() => null);
  const guild = oAuthGuild ? await oAuthGuild.fetch().catch(() => null) : null;
  if (!guild) {
    console.error(`❌ Servidor com ID ${config.guildId} não foi encontrado.`);
    client.destroy();
    process.exit(1);
  }

  console.log(`🏰 Servidor alvo: ${guild.name} (${guild.id})`);
  console.log(`📋 Total de templates carregados: ${config.templates.length}\n`);

  let processedCount = 0;

  for (const tpl of config.templates) {
    if (filterKey && tpl.key !== filterKey) continue;
    if (filterChannel && tpl.channelId !== filterChannel && !tpl.channelName.includes(filterChannel)) continue;

    console.log(`───────────────────────────────────────────────────────────`);
    console.log(`📌 Processando: [${tpl.key}] -> #${tpl.channelName} (${tpl.channelId})`);

    const channel = await guild.channels.fetch(tpl.channelId).catch(() => null);
    if (!channel || !(channel instanceof TextChannel)) {
      console.warn(`⚠️ Canal não encontrado ou não é canal de texto. Pulando...`);
      continue;
    }

    const colorHex = (tpl.embed.color || config.defaultColor || '#A9F504') as `#${string}`;
    const embed = new EmbedBuilder()
      .setColor(colorHex)
      .setTitle(tpl.embed.title)
      .setDescription(tpl.embed.description)
      .setTimestamp();

    const thumb = tpl.embed.thumbnail || config.defaultThumbnail;
    if (thumb) embed.setThumbnail(thumb);

    if (tpl.embed.image) embed.setImage(tpl.embed.image);

    if (tpl.embed.footer) {
      const footerIcon = tpl.embed.footer.iconURL || thumb;
      embed.setFooter({
        text: tpl.embed.footer.text,
        ...(footerIcon ? { iconURL: footerIcon } : {}),
      });
    }

    if (tpl.embed.fields && Array.isArray(tpl.embed.fields)) {
      for (const field of tpl.embed.fields) {
        embed.addFields({
          name: field.name,
          value: field.value,
          inline: Boolean(field.inline),
        });
      }
    }

    const components: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];

    // Se for gatilho de tickets oficial da Venoy
    if (tpl.ticketTrigger) {
      const ticketRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('ticket_open_panel_trigger')
          .setLabel('📩 Abrir Atendimento')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🎫'),
      );
      components.push(ticketRow);
    }

    // Botões normais (links ou botões de ação)
    if (tpl.buttons && tpl.buttons.length > 0) {
      const buttonRow = new ActionRowBuilder<ButtonBuilder>();
      for (const btn of tpl.buttons) {
        const b = new ButtonBuilder().setLabel(btn.label);
        if (btn.emoji) b.setEmoji(btn.emoji);

        if (btn.url) {
          b.setStyle(ButtonStyle.Link).setURL(btn.url);
        } else if (btn.customId) {
          const style = btn.style === 'Secondary' ? ButtonStyle.Secondary : ButtonStyle.Primary;
          b.setStyle(style).setCustomId(btn.customId);
        }
        buttonRow.addComponents(b);
      }
      components.push(buttonRow);
    }

    if (isDryRun) {
      console.log(`✅ [DRY-RUN] Embed validado com sucesso para #${channel.name}!`);
      processedCount++;
      continue;
    }

    // Limpar mensagens anteriores do bot no canal se solicitado
    if (shouldClear) {
      try {
        const messages = await channel.messages.fetch({ limit: 20 });
        const botMessages = messages.filter((m) => m.author.id === client.user?.id);
        if (botMessages.size > 0) {
          console.log(`🧹 Removendo ${botMessages.size} mensagens antigas do bot em #${channel.name}...`);
          for (const [, msg] of botMessages) {
            await msg.delete().catch(() => null);
          }
        }
      } catch (e) {
        console.warn(`Não foi possível limpar mensagens em #${channel.name}:`, e);
      }
    }

    try {
      const messagePayload: { embeds: EmbedBuilder[]; components?: any[] } = {
        embeds: [embed],
      };
      if (components.length > 0) {
        messagePayload.components = components;
      }
      const sent = await channel.send(messagePayload);
      console.log(`✨ Mensagem enviada com sucesso! (ID: ${sent.id})`);
      processedCount++;
    } catch (err) {
      console.error(`❌ Erro ao enviar mensagem no canal #${channel.name}:`, err);
    }
  }

  console.log(`\n===========================================================`);
  console.log(`🎉 Concluído! Total de templates processados: ${processedCount}`);
  console.log(`===========================================================\n`);

  client.destroy();
  process.exit(0);
}

run().catch((err) => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
