<div align="center">

# venoyRoxy

Bot para Discord com painel por servidor e login via OAuth2.

[Comandos](src/bot/commands) · [Configuração](.env.example) · [Docker](#docker)

<img src="public/mascot.png" alt="Mascote da Roxy" width="155" />

</div>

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

Em produção, troque pelo domínio HTTPS usado no `.env`.

## 2. Configurar o projeto

```bash
cp .env.example .env
```

Preencha o arquivo `.env`:

```env
DISCORD_TOKEN=token_do_bot
DISCORD_CLIENT_ID=application_id
DISCORD_CLIENT_SECRET=client_secret
DISCORD_REDIRECT_URI=http://localhost:3000/auth/discord/callback
PORT=3000
NODE_ENV=development
SESSION_SECRET=uma_chave_grande_e_aleatoria_com_32_caracteres_ou_mais
DEV_GUILD_ID=id_do_servidor_de_teste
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

Com `DEV_GUILD_ID` preenchido, os comandos são registrados apenas no servidor de desenvolvimento e aparecem quase imediatamente. Com o campo vazio, serão registrados globalmente.

## 4. Iniciar

Desenvolvimento:

```bash
npm run dev
```

Produção:

```bash
npm run build
npm start
```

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
