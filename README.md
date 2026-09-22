<div align="center">

# 🤖 Roxy — Bot para Discord & Dashboard Web 💚

<p align="center">
  <img src="./assets/preview-banner.svg" alt="Roxy Discord Bot & Dashboard Preview" width="100%" style="border-radius: 14px;" />
</p>

[![Discord.js](https://img.shields.io/badge/Discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white&labelColor=0B0F17)](https://discord.js.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-10B981?style=for-the-badge&logo=node.js&labelColor=0B0F17)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-4.21-38BDF8?style=for-the-badge&logo=express&labelColor=0B0F17)](https://expressjs.com/)
[![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-16A34A?style=for-the-badge&labelColor=0B0F17)](./LICENSE)

<p align="center">
  <b>💚 Bot multifuncional para Discord com comandos de moderação, música e painel de controle web.</b>
</p>

</div>

---

## 📌 Visão Geral

O **Roxy** é um ecossistema completo para servidores do Discord, combinando um bot moderno e responsivo com um **Dashboard Web** administrativo via OAuth2. Projetado para oferecer controle total sobre comunidades, ele automatiza moderação, reproduz áudios de alta fidelidade e permite que administradores configurem o comportamento do bot visualmente através do navegador.

---

## ✨ Principais Funcionalidades

- ⚡ **Comandos de Barra Modernos (Slash Commands - `/`)**: Integração completa com o sistema nativo de autocomplete e validação do Discord v14.
- 🛡️ **Auto-Moderação & Anti-Spam**: Filtro automático de links maliciosos, controle de spam de menções e registro de auditoria (*Audit Logs*).
- 🎵 **Player de Música de Alta Fidelidade**: Fila de reprodução dinâmica, suporte a controle de volume, pause, skip e exibição de capa da faixa.
- 🌐 **Web Dashboard com Discord OAuth2**:
  - Login seguro via credenciais do Discord.
  - Ativação e desativação de módulos com um clique.
  - Customização de canais de boas-vindas e regras.
- 📊 **Métricas de Performance**: Monitoramento de ping, tempo de atividade (Uptime) e memória consumida.

---

## 📂 Arquitetura do Projeto

```text
venoyRoxy/
├── assets/
│   └── preview-banner.svg     # Banner visual do bot e dashboard
├── src/                       # Código-fonte principal
│   ├── commands/              # Comandos (/moderacao, /musica, /utilitarios)
│   ├── events/                # Handlers de eventos (interactionCreate, ready, messageCreate)
│   ├── dashboard/             # Servidor Express com rotas OAuth2 e templates
│   └── index.js               # Inicialização do client Discord.js
├── .env.example               # Template de variáveis de ambiente
├── .gitignore                 # Arquivos ignorados pelo Git
├── package.json               # Dependências e scripts
└── README.md                  # Documentação do projeto
```

---

## 🚀 Como Executar Localmente

### Pré-requisitos
- **Node.js** (versão 20 ou superior)
- Uma aplicação criada no [Discord Developer Portal](https://discord.com/developers/applications)

### Passo a Passo

```bash
# 1. Clonar o repositório
git clone https://github.com/paulovenoy/venoyRoxy.git

# 2. Entrar na pasta do projeto
cd venoyRoxy

# 3. Instalar as dependências
npm install

# 4. Configurar as variáveis de ambiente
cp .env.example .env
# Edite o arquivo .env com seu token e chaves do Discord

# 5. Iniciar o bot e dashboard
npm start
```

---

<div align="center">
  <sub>Desenvolvido com 💚 por <b>Paulo Venoy</b> • Venoy Studio</sub>
</div>
