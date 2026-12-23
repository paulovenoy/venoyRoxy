import { Client, GatewayIntentBits } from 'discord.js';
import type { EmbedBuilder } from 'discord.js';
import { readTemplates, templateChannel, templateMessage } from '../bot/templates.js';

async function run() {
  const config = await readTemplates();
  const dryRun = process.argv.includes('--dry-run');
  const clear = process.argv.includes('--clear');
  const option = (name: string) => process.argv.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1);
  const key = option('--key');
  const channel = option('--channel');
  const selected = config.templates.filter((entry) =>
    (!key || entry.key === key) && (!channel || entry.channelId === channel || entry.channelName.includes(channel)),
  );
  if (!selected.length) throw new Error('Nenhuma mensagem corresponde aos filtros informados.');

  if (dryRun) {
    for (const entry of selected) {
      const message = templateMessage(entry, config);
      for (const embed of message.embeds as EmbedBuilder[]) embed.toJSON();
      console.log(`Validado: ${entry.key} → ${entry.channelName}`);
    }
    console.log(`${selected.length} mensagens validadas.`);
    return;
  }

  const { env } = await import('../env.js');
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  let published = 0;
  try {
    await client.login(env.DISCORD_TOKEN);
    const guild = await client.guilds.fetch(config.guildId);
    for (const entry of selected) {
      try {
        const target = await templateChannel(guild, entry.channelId);
        if (clear) {
          const messages = await target.messages.fetch({ limit: 20 });
          for (const message of messages.values()) {
            if (message.author.id === client.user?.id) await message.delete();
          }
        }
        const message = await target.send(templateMessage(entry, config));
        console.log(`${entry.key}: ${message.url}`);
        published++;
      } catch (error) {
        console.error(`Falha ao publicar ${entry.key}.`, error);
      }
    }
  } finally {
    client.destroy();
  }

  console.log(`${published}/${selected.length} mensagens publicadas.`);
  if (published !== selected.length) process.exitCode = 1;
}

void run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
