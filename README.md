<div align="center">

# venoyRoxy

**Um bot Discord com painel de administração e gestão por comunidade.**

![Node.js](https://img.shields.io/badge/Node.js-4169E1?style=flat-square) ![TypeScript](https://img.shields.io/badge/TypeScript-111827?style=flat-square) ![Discord.js](https://img.shields.io/badge/Discord.js-4169E1?style=flat-square) ![Express](https://img.shields.io/badge/Express-111827?style=flat-square)

Bot para Discord com painel por servidor e login via OAuth2.

[Guia de comandos](GUIA.md) · [Código dos comandos](src/bot/commands) · [Configuração](.env.example) · [Docker](#docker)

<img src="public/mascot.png" alt="Mascote da Roxy" width="155" />

</div>

---

## Visão geral

A Roxy combina comandos, boas-vindas, cargos, níveis, suporte e configurações por servidor em uma experiência com dashboard e login via Discord.

| Recurso | Experiência |
| :--- | :--- |
| **Comunidade** | Mensagens de boas-vindas, cargos e níveis. |
| **Administração** | Painel OAuth2 e configuração individual por comunidade. |
| **Interação** | Comandos de ajuda, jogos e utilidades. |

> Configure somente permissões necessárias ao bot e não compartilhe tokens, secrets ou arquivos de ambiente.

## A primeira entrada no servidor

Entre no painel com uma conta que possa gerenciar o servidor. Escolha o canal de boas-vindas e experimente uma mensagem como esta.

> Oi, {user}! Com você, o {server} chegou a {count} membros.

Configure o cargo de entrada e o canal de logs. Se você administra duas comunidades, repita a configuração na segunda para usar mensagens e cargos diferentes.

## Recursos

- Comandos `/ping`, `/ajuda`, `/servidor`, `/usuario`, `/embed` e `/limpar`.
- Ativação ou desativação de cada comando por servidor.
- Mensagem de boas-vindas com `{user}`, `{server}` e `{count}`.
- Cargo automático para novos membros.
- Logs de entrada, saída e mensagens apagadas.
- Envio de embed pelo Discord ou pelo dashboard.
- Login com OAuth2 usando os escopos `identify` e `guilds`.
- Dashboard mostra apenas servidores onde o usuário é dono ou possui **Gerenciar Servidor**.
- Validação de formulários, proteção CSRF, rate limit, CSP e cookies `HttpOnly`.
- Configurações persistidas em `data/guild-config.json`.
- Dockerfile e Docker Compose prontos.

## Requisitos

- **Node.js 24.17.0 ou superior**.
- Uma aplicação criada no Discord Developer Portal.
- O bot precisa estar instalado no servidor para que o painel consiga configurá-lo.

## 1. Criar a aplicação no Discord

1. Abra o Discord Developer Portal e crie uma aplicação.
2. Na seção **Bot**, crie o bot e copie o token.
3. Ainda em **Bot**, ative **Server Members Intent** e **Message Content Intent**. O [cliente](src/bot/client.ts) solicita ambos ao conectar.
4. Em **OAuth2**, copie o `Client ID` e gere ou copie o `Client Secret`.
5. Cadastre esta Redirect URI exatamente:

```text
http://localhost:3000/auth/discord/callback
```

Em produção, cadastre a mesma rota no domínio HTTPS do painel.

## 2. Configurar o projeto

```bash
cp .env.example .env
```

Para rodar somente o bot, preencha `DISCORD_TOKEN` no `.env`. Defina `DISCORD_CLIENT_ID` para registrar comandos manualmente. Para usar o painel web, preencha também as variáveis de OAuth2 e sessão:

```env
DISCORD_TOKEN=token_do_bot
DISCORD_CLIENT_ID=application_id
DISCORD_CLIENT_SECRET=client_secret
DISCORD_REDIRECT_URI=http://localhost:3000/auth/discord/callback
PORT=3000
NODE_ENV=development
SESSION_SECRET=uma_chave_grande_e_aleatoria_com_32_caracteres_ou_mais
DEV_GUILD_ID=
REGISTER_COMMANDS_ON_START=false
```

Para gerar uma chave de sessão segura:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

## 3. Instalar e registrar os comandos

```bash
npm ci
npm run deploy
```

Com `DEV_GUILD_ID` preenchido, o registro é restrito ao servidor de testes. Use `npm run deploy -- --global` para registrar globalmente, incluindo os comandos que funcionam nas DMs da Roxy.

## Painel na Discloud

O `discloud.config` inicia somente o bot e registra os comandos globais ao conectar. Para publicar o painel opcional no mesmo processo, use `discloud.site.config.example` como `discloud.config` no pacote de upload e substitua `SEU_SUBDOMINIO` pelo nome criado na Discloud. O modo site exige o plano Platinum ou superior e a porta 8080. [Guia de subdomínios da Discloud](https://docs.discloud.com/en/faq/general-questions/how-to-create-a-subdomain)

1. Faça backup dos JSON de `data/` e confira as variáveis do aplicativo atual na Discloud antes de atualizar. Inclua o `package-lock.json` no deploy para fixar as versões verificadas das dependências.
2. Crie o subdomínio e registre `https://SEU_SUBDOMINIO.discloud.app/auth/discord/callback` no Discord Developer Portal, em **OAuth2 → Redirects**.
3. Nas variáveis da Discloud, mantenha `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` e `SESSION_SECRET`. Configure `DISCORD_REDIRECT_URI` com a URL do passo anterior, `NODE_ENV=production`, `PORT=8080` e `REGISTER_COMMANDS_ON_START=true`. Depois de registrar os comandos, você pode remover essa última variável.
4. Atualize a aplicação e abra `https://SEU_SUBDOMINIO.discloud.app/dashboard`. Se a mudança de tipo exigir outro aplicativo, copie os dados para ele e pare a instância antiga durante a troca. Com o painel ativo, abra `https://SEU_SUBDOMINIO.discloud.app/health` para conferir a conexão. A rota dispensa login e responde HTTP 200 com `discordReady: true` quando o bot está conectado ao Discord. Uma resposta HTTP 503 com `discordReady: false` indica que o painel está no ar e o cliente Discord ainda não está pronto. No modo somente bot, o servidor web fica desativado.

A verificação de membros do Discord com migração é opcional. Para habilitar, configure `VERIFICATION_OWNER_ID` com o ID Discord do responsável e cadastre também a URL `/auth/verify/callback` no mesmo domínio. Guarde os JSON de execução e os segredos fora do Git.

## Perfis Roblox e DM

Em `/ajuda`, escolha uma categoria no menu e abra o guia de qualquer comando disponível. Também é possível ir direto com `/ajuda comando:roblox`. Use `/rank` para ver o progresso de XP e `/top pagina:2` para navegar pelo ranking.

O cartão de `/roblox` tem abas para perfil, avatar de corpo inteiro, itens em uso, experiências criadas e favoritas, grupos, inventário de avatar e colecionáveis. As listas maiores têm botões de página. O inventário é consultado apenas quando o Roblox informa que ele é público.

## Cargos de XP, voz e jogos

- **`/niveis instalar`** cria o separador **────✦ LEVELS** e 12 cargos, de **Iniciante (0–10)** até **Al Capone (111–120)**. A Roxy atualiza o cargo quando o membro entra ou ganha XP. O último cargo também vale acima de 120.
- **`/niveis personalizar`** altera nome, cor e nível inicial de uma faixa. **`/niveis sincronizar`** aplica a progressão a participantes existentes. **`/niveis publicar`** cria ou atualiza a vitrine **#cargos-xp** na categoria **────✦ LEVELS**. A criação dos cargos exige **Gerenciar cargos** e o cargo da Roxy acima das faixas.

- **`/call criar nome:Lobby privada:true`** cria uma sala de voz temporária. **`/call convidar`** libera o acesso de um membro e envia o link por DM quando possível. **`/call fechar`** encerra a sala. O bot precisa de **Gerenciar canais** e, para convites privados, de permissão para editar os acessos do canal. Salas sem pessoas são removidas após cinco minutos.
- **`/dado`**, **`/escolher`** e **`/duelo`** adicionam rolagem de dados, escolha aleatória e pedra, papel ou tesoura. A central **`/ajuda`** agrupa os comandos por tema e mostra sugestões ao digitar o nome de um comando.

Use `/roblox perfil:Roblox`, digite `roblox @Roblox` na DM da Roxy ou abra **Consultar Roblox** no painel. A busca aceita @username, ID e link de perfil, e exibe dados públicos. `/painel` abre o dashboard, `/status` exibe a conexão e `/suporte` orienta sobre tickets. Na DM, digite `menu` para voltar ao atendimento.

## 4. Iniciar

Desenvolvimento:

```bash
npm run dev
```

Produção:

```bash
npm start
```

Para habilitar o painel local, configure as variáveis de OAuth2 e inicie com `npm start -- --dashboard`.

`npm start` registra os comandos globais na conexão. Durante o desenvolvimento, use `npm run dev` e `npm run deploy` com `DEV_GUILD_ID` para testar o registro em um servidor específico.

Acesse:

```text
http://localhost:3000
```

## Docker

```bash
cp .env.example .env
# preencha o .env
docker compose up -d --build
```

O volume `./data:/app/data` mantém as configurações após recriar o contêiner.

## Permissões solicitadas pelo convite

O projeto não solicita `Administrador`. O convite pede somente:

- Ver canais
- Enviar mensagens
- Inserir links/embeds
- Ler histórico de mensagens
- Gerenciar mensagens
- Gerenciar cargos

Para o cargo automático funcionar, o cargo do bot deve estar acima do cargo que será entregue.

## Estrutura

```text
src/
├── bot/
│   ├── commands/          # Slash commands
│   ├── client.ts          # Cliente e intents
│   └── events.ts          # Boas-vindas, autorole e logs
├── config/
│   ├── defaults.ts
│   └── store.ts           # Persistência JSON atômica
├── dashboard/
│   ├── discord-api.ts     # OAuth2 e API de usuário
│   ├── server.ts          # Rotas e validações
│   ├── session.ts         # Sessões assinadas em memória
│   └── views.ts           # Interface HTML
├── deploy-commands.ts
├── env.ts
└── index.ts
```

## Observações de produção

- As configurações dos servidores ficam em arquivo JSON e funcionam bem em uma única instância. Para várias réplicas, substitua o `ConfigStore` por PostgreSQL, MySQL ou Redis.
- As sessões do dashboard ficam em memória; reiniciar o processo desconecta os usuários do painel. Em múltiplas instâncias, use um armazenamento compartilhado de sessões.
- Use HTTPS e `NODE_ENV=production` para ativar o cookie `Secure`.
- Nunca publique `.env`, token do bot ou client secret.

---

<div align="center">

**VENOY STUDIO · PAULO VENOY**

[Perfil](https://github.com/paulovenoy) · [Venoy Studio](https://venoystudio.online/) · [Instagram](https://instagram.com/paulovenoy)

</div>
