import { Client, GatewayIntentBits, ChannelType } from 'discord.js';
import { env } from './env.js';

async function audit() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
    ],
  });

  await client.login(env.DISCORD_TOKEN);
  console.log(`\n✅ Bot logado com sucesso como: ${client.user?.tag} (${client.user?.id})\n`);

  const guilds = await client.guilds.fetch();
  console.log(`Total de servidores conectados: ${guilds.size}\n`);

  for (const [guildId, oAuthGuild] of guilds) {
    const guild = await oAuthGuild.fetch();
    console.log(`=======================================================`);
    console.log(`🏰 Servidor: ${guild.name} (ID: ${guild.id})`);
    console.log(`👥 Membros: ${guild.memberCount}`);
    console.log(`=======================================================`);

    const channels = await guild.channels.fetch();
    
    // Agrupar por categorias
    const categories = channels.filter(c => c && c.type === ChannelType.GuildCategory);
    const noCategory = channels.filter(c => c && !c.parentId && c.type !== ChannelType.GuildCategory);

    console.log(`\n📌 [SEM CATEGORIA]:`);
    for (const [, ch] of noCategory) {
      if (!ch) continue;
      console.log(`  - #${ch.name} (Tipo: ${ChannelType[ch.type]} | ID: ${ch.id})`);
    }

    for (const [, cat] of categories) {
      if (!cat) continue;
      console.log(`\n📁 [CATEGORIA] ${cat.name} (ID: ${cat.id}):`);
      const children = channels.filter(c => c && c.parentId === cat.id);
      for (const [, ch] of children) {
        if (!ch) continue;
        console.log(`  - #${ch.name} (Tipo: ${ChannelType[ch.type]} | ID: ${ch.id})`);
      }
    }

    console.log(`\n🎭 [CARGOS]:`);
    const roles = await guild.roles.fetch();
    for (const [, role] of roles) {
      console.log(`  - @${role.name} (Posição: ${role.position} | ID: ${role.id})`);
    }
  }

  client.destroy();
  process.exit(0);
}

audit().catch((err) => {
  console.error('Erro na auditoria:', err);
  process.exit(1);
});
