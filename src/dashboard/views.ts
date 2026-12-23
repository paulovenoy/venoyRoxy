import { commands } from '../bot/commands/index.js';
import { env } from '../env.js';
import { robloxLookupMessages, type RobloxLookup } from '../lib/roblox.js';
import type { Guild, Role } from 'discord.js';
import type {
  DiscordOAuthGuild,
  DiscordOAuthUser,
  EconomyProfile,
  GuildSettings,
  TicketData,
  VerifiedUser,
} from '../types.js';
import type { FlashMessage } from './session.js';

export interface DashboardGuildCard {
  guild: DiscordOAuthGuild;
  botInstalled: boolean;
  inviteUrl: string;
  memberCount?: number;
}

export interface GuildPageData {
  guild: Guild;
  settings: GuildSettings;
  channels: Array<{ id: string; name: string }>;
  roles: Role[];
  csrfToken: string;
  flash?: FlashMessage;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function userAvatarUrl(user: DiscordOAuthUser): string {
  if (user.avatar) {
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`;
  }
  return 'https://cdn.discordapp.com/embed/avatars/0.png';
}

function guildIconUrl(guild: DiscordOAuthGuild): string {
  if (guild.icon) {
    return `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`;
  }
  return 'https://cdn.discordapp.com/embed/avatars/1.png';
}

function flashHtml(flash?: FlashMessage): string {
  if (!flash) return '';
  return `<div class="flash-box flash-${escapeHtml(flash.type)}"><span>${flash.type === 'success' ? '✅' : '⚠️'}</span> <span>${escapeHtml(flash.text)}</span></div>`;
}

function optionList(
  items: Array<{ id: string; name: string }>,
  selected: string,
  placeholder: string,
): string {
  return [
    `<option value="">${escapeHtml(placeholder)}</option>`,
    ...items.map(
      (item) =>
        `<option value="${escapeHtml(item.id)}"${item.id === selected ? ' selected' : ''}># ${escapeHtml(item.name)}</option>`,
    ),
  ].join('');
}

function commandToggle(
  key: keyof GuildSettings['commands'],
  label: string,
  settings: GuildSettings,
): string {
  const isChecked = settings.commands?.[key] ?? true;
  return `<label class="toggle-item">
    <div>
      <strong style="color:#fff">/${escapeHtml(key)}</strong>
      <small style="display:block;color:var(--muted);font-size:0.75rem">${escapeHtml(label)}</small>
    </div>
    <input type="checkbox" name="command_${escapeHtml(key)}"${isChecked ? ' checked' : ''}>
  </label>`;
}

function layout(options: {
  title: string;
  content: string;
  user?: DiscordOAuthUser;
  csrfToken?: string;
  guildId?: string;
  guildName?: string;
  activePage?: string;
}): string {
  const authBadge = options.user
    ? `<div class="user-badge-card">
        <img src="${escapeHtml(userAvatarUrl(options.user))}" class="user-badge-avatar" alt="User">
        <span style="font-weight:700;font-size:0.85rem">${escapeHtml(options.user.global_name ?? options.user.username)}</span>
        <form method="post" action="/logout" style="margin:0">
          <input type="hidden" name="_csrf" value="${escapeHtml(options.csrfToken ?? '')}">
          <button style="background:transparent;border:none;color:var(--muted);font-size:0.75rem;cursor:pointer" type="submit">(Sair)</button>
        </form>
      </div>`
    : '<a class="btn-pill btn-cyan" href="/login">Entrar com Discord</a>';

  const active = options.activePage ?? 'dashboard';
  const guildId = options.guildId ?? '';

  const navItems = [
    { section: 'MENU' },
    { id: 'dashboard', icon: '🎛️', title: 'Servidores', href: '/dashboard' },
    { id: 'roblox', icon: '🎮', title: 'Consultar Roblox', href: '/dashboard/roblox' },
    ...(guildId
      ? [
          { section: 'CONFIGURAÇÕES' },
          { id: 'settings', icon: '⚙️', title: 'Servidor', href: `/dashboard/guild/${guildId}` },
          { section: 'RECURSOS' },
          { id: 'tickets', icon: '🎫', title: 'Tickets', href: `/dashboard/guild/${guildId}/tickets` },
          ...(options.user?.id === env.VERIFICATION_OWNER_ID ? [{ id: 'verification', icon: '🔐', title: 'Verificação', href: `/dashboard/guild/${guildId}/verification` }] : []),
          { id: 'economy', icon: '🪙', title: 'RoxyCoins', href: `/dashboard/guild/${guildId}/economy` },
        ]
      : []),
  ];

  const sidebarHtml = navItems
    .map((item) => {
      if ('section' in item && item.section) {
        return `<div class="sidebar-heading">${escapeHtml(item.section)}</div>`;
      }
      const isActive = item.id === active ? ' active' : '';
      return `<a class="nav-pill${isActive}" href="${escapeHtml(item.href!)}">
        <div class="nav-pill-left"><span>${item.icon}</span><span>${escapeHtml(item.title!)}</span></div>
      </a>`;
    })
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title)} · Roxy Assistente</title>
  <link rel="stylesheet" href="/assets/dashboard.css?v=31">
</head>
<body>
  <div class="ambient-blur"></div>

  <div class="app-frame">
    <!-- Header Topbar -->
    <header class="app-header">
      <a href="/" class="brand-pill">
        <img src="/assets/mascot.png" class="brand-roxy-avatar" alt="Roxy Mascot">
        <span>Roxy Assistente</span>
      </a>

      ${authBadge}
    </header>

    <!-- Body Layout -->
    <div class="app-body">
      ${options.user ? `<aside class="app-sidebar">${sidebarHtml}</aside>` : ''}

      <main class="app-content">
        ${options.content}
      </main>
    </div>
  </div>
</body>
</html>`;
}

export function homeView(options: {
  user?: DiscordOAuthUser;
  csrfToken: string;
  inviteUrl: string;
  discordReady: boolean;
}): string {
  const action = options.user
    ? '<a class="btn-pill btn-cyan" href="/dashboard">Abrir painel</a>'
    : '<a class="btn-pill btn-cyan" href="/login">Entrar com Discord</a>';

  return layout({
    title: 'Início',
    ...(options.user ? { user: options.user } : {}),
    csrfToken: options.csrfToken,
    content: `
      <section class="roxy-home">
        <div>
          <p class="roxy-connection">${options.discordReady ? '● Roxy conectada ao Discord' : '◌ Roxy desconectada do Discord'}</p>
          <h1>Gerencie sua comunidade com a Roxy</h1>
          <p>Configure tickets, moderação e RoxyCoins. Consulte perfis públicos do Roblox pelo painel ou pelo Discord.</p>
          <div class="roxy-actions">${action}
            <a class="btn-pill btn-purple" href="${escapeHtml(options.inviteUrl)}">Adicionar ao Discord</a>
          </div>
        </div>
        <img width="180" height="180" src="/assets/mascot.png" alt="">
      </section>`,
  });
}

export function robloxView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  query?: string;
  result?: RobloxLookup;
}): string {
  const result = options.result;
  let details = '';
  if (result?.status === 'found') {
    const { profile } = result;
    const created = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(profile.created));
    details = `<section class="panel-box roxy-tool" aria-labelledby="profile-name">
      <h2 id="profile-name">${escapeHtml(profile.displayName)}</h2>
      <p>@${escapeHtml(profile.name)}</p>
      <dl class="roxy-profile">
        <div><dt>ID</dt><dd>${escapeHtml(profile.id)}</dd></div>
        <div><dt>Conta criada</dt><dd>${escapeHtml(created)}</dd></div>
        <div><dt>Situação</dt><dd>${profile.isBanned ? 'Banida' : 'Sem banimento informado'}</dd></div>
        <div><dt>Selo verificado</dt><dd>${profile.hasVerifiedBadge ? 'Sim' : 'Sem selo informado'}</dd></div>
      </dl>
      <a class="btn-pill btn-purple" href="${escapeHtml(profile.url)}">Abrir perfil no Roblox</a>
    </section>`;
  } else if (result) {
    details = `<p class="flash-box flash-error roxy-tool" role="alert">${escapeHtml(robloxLookupMessages[result.status])}</p>`;
  }
  return layout({
    title: 'Consultar Roblox', user: options.user, csrfToken: options.csrfToken, activePage: 'roblox',
    content: `<section class="panel-box roxy-tool">
      <h1>Consultar perfil do Roblox</h1>
      <p>Busque pelo @username, ID numérico ou link do perfil público.</p>
      <form method="post" action="/dashboard/roblox">
        <input type="hidden" name="_csrf" value="${escapeHtml(options.csrfToken)}">
        <div class="field"><label for="perfil">Perfil do Roblox</label>
          <input id="perfil" name="perfil" type="text" value="${escapeHtml(options.query)}"
            maxlength="180" autocomplete="off" spellcheck="false" required>
        </div>
        <button class="btn-pill btn-cyan" type="submit">Consultar</button>
      </form>
    </section>${details}`,
  });
}

export function verificationConsentView(csrfToken: string): string {
  return layout({ title: 'Verificação do Discord', content: `
    <section class="panel-box roxy-tool">
      <h1>Verificação do Discord</h1>
      <p>Ao continuar, a Roxy registra sua conta e salva uma autorização do Discord. O responsável pela verificação pode usar essa autorização para adicionar sua conta a um servidor em caso de migração.</p>
      <form method="post" action="/verify">
        <input type="hidden" name="_csrf" value="${escapeHtml(csrfToken)}">
        <button class="btn-pill btn-cyan" type="submit">Continuar com Discord</button>
      </form>
    </section>` });
}

export function dashboardView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  guilds: DashboardGuildCard[];
  flash?: FlashMessage;
}): string {
  const installedGuilds = options.guilds.filter((g) => g.botInstalled);
  const availableGuilds = options.guilds.filter((g) => !g.botInstalled);

  const installedCards = installedGuilds.length
    ? installedGuilds
        .map(({ guild }) => `
          <article class="server-card-3d">
            <div class="server-card-banner installed">
              <img src="${escapeHtml(guildIconUrl(guild))}" class="server-card-icon" alt="Icon">
            </div>
            <div class="server-card-body">
              <div class="server-card-title">${escapeHtml(guild.name)}</div>
              <div class="server-card-meta">
                <span class="role-badge">● Conectado</span>
                <a class="btn-pill btn-cyan" href="/dashboard/guild/${escapeHtml(guild.id)}">Gerenciar</a>
              </div>
            </div>
          </article>`)
        .join('')
    : '<div class="panel-box" style="text-align:center;padding:32px"><p style="color:var(--muted)">Nenhum servidor com a Roxy instalada onde você possua permissões de administração.</p></div>';

  const availableCards = availableGuilds.length
    ? availableGuilds
        .map(({ guild, inviteUrl }) => `
          <article class="server-card-3d">
            <div class="server-card-banner">
              <img src="${escapeHtml(guildIconUrl(guild))}" class="server-card-icon" alt="Icon">
            </div>
            <div class="server-card-body">
              <div class="server-card-title">${escapeHtml(guild.name)}</div>
              <div class="server-card-meta">
                <span class="role-badge">○ Não instalado</span>
                <a class="btn-pill btn-yellow" href="${escapeHtml(inviteUrl)}" target="_blank">Adicionar</a>
              </div>
            </div>
          </article>`)
        .join('')
    : '';

  return layout({
    title: 'Selecione um Servidor',
    user: options.user,
    csrfToken: options.csrfToken,
    activePage: 'dashboard',
    content: `
      ${flashHtml(options.flash)}
      
      <div class="title-row">
        <h1>Selecione um Servidor</h1>
      </div>

      <div class="panel-box">
        <div class="panel-title">⚡ Servidores Ativos (${installedGuilds.length})</div>
        <div class="panel-sub">Servidores onde a Roxy está adicionada e pronta para configuração.</div>
        <div class="servers-grid">${installedCards}</div>
      </div>

      ${availableGuilds.length ? `
        <div class="panel-box" style="margin-top:28px">
          <div class="panel-title">➕ Outros Servidores (${availableGuilds.length})</div>
          <div class="panel-sub">Servidores que você administra mas a Roxy ainda não foi instalada.</div>
          <div class="servers-grid">${availableCards}</div>
        </div>
      ` : ''}`,
  });
}

export function guildView(options: {
  user: DiscordOAuthUser;
  data: GuildPageData;
}): string {
  const { guild, settings, channels, roles, csrfToken, flash } = options.data;

  const welcome = settings.welcome ?? { enabled: false, channelId: '', message: '' };
  const logs = settings.logs ?? { enabled: false, channelId: '' };
  const levelSystem = settings.levelSystem ?? { enabled: true, announceChannelId: '', levelUpMessage: '' };
  const ticket = settings.ticket ?? { enabled: false, categoryId: '', supportRoleId: '', logsChannelId: '', type: 'buttons', aiEnabled: true, defaultMessages: [] };

  const roleOptions = [
    '<option value="">Nenhum cargo automático</option>',
    ...roles.map(
      (role) =>
        `<option value="${escapeHtml(role.id)}"${role.id === (settings.autoRoleId ?? '') ? ' selected' : ''}>${escapeHtml(role.name)}</option>`,
    ),
  ].join('');

  const supportRoleOptions = [
    '<option value="">Selecione um cargo</option>',
    ...roles.map(
      (role) =>
        `<option value="${escapeHtml(role.id)}"${role.id === (ticket.supportRoleId ?? '') ? ' selected' : ''}>${escapeHtml(role.name)}</option>`,
    ),
  ].join('');

  return layout({
    title: guild.name,
    user: options.user,
    csrfToken,
    guildId: guild.id,
    guildName: guild.name,
    activePage: 'settings',
    content: `
      ${flashHtml(flash)}

      <div class="title-row">
        <div>
          <div style="font-size:0.8rem;color:var(--muted)"><a href="/dashboard">Servidores</a> / <span>${escapeHtml(guild.name)}</span></div>
          <h1>Configurações do Servidor</h1>
        </div>
      </div>

      <div class="guild-settings-grid">
        <div>
          <form method="post" action="/dashboard/guild/${escapeHtml(guild.id)}/settings" class="form-stack">
            <input type="hidden" name="_csrf" value="${escapeHtml(csrfToken)}">

            <!-- Moderação Geral -->
            <div class="panel-box">
              <div class="panel-title">⚙️ Aparência & Moderação Geral</div>
              <div class="panel-sub">Logs de auditoria, cargo automático e anti-invite.</div>

              <div class="form-stack">
                <label class="toggle-item">
                  <div><strong>Anti-Invite Automático</strong></div>
                  <input type="checkbox" name="antiInvite"${settings.antiInvite ? ' checked' : ''}>
                </label>

                <label class="toggle-item">
                  <div><strong>Logs de Auditoria</strong></div>
                  <input type="checkbox" name="logsEnabled"${logs.enabled ? ' checked' : ''}>
                </label>

                <div class="field">
                  <label>Canal de logs</label>
                  <select name="logsChannelId">${optionList(channels, logs.channelId ?? '', 'Selecione um canal')}</select>
                </div>

                <div class="field">
                  <label>Canal de sugestões</label>
                  <select name="suggestionsChannelId">${optionList(channels, settings.suggestionsChannelId ?? '', 'Selecione um canal')}</select>
                </div>

                <div class="field">
                  <label>Cargo automático</label>
                  <select name="autoRoleId">${roleOptions}</select>
                </div>

                <div class="field">
                  <label>Chave PIX do servidor</label>
                  <input type="text" name="pixKey" value="${escapeHtml(settings.pixKey ?? '')}" placeholder="CPF, CNPJ, E-mail...">
                </div>

                <div class="field">
                  <label>Cor padrão das Embeds</label>
                  <div class="dots-row">
                    <input type="color" name="defaultEmbedColor" id="colorInput" value="${escapeHtml(settings.defaultEmbedColor ?? '#9CDF05')}" style="width:40px;height:32px;padding:2px;cursor:pointer">
                    <span class="dot" style="background:#9CDF05" onclick="document.getElementById('colorInput').value='#9CDF05'"></span>
                    <span class="dot" style="background:#57F287" onclick="document.getElementById('colorInput').value='#57F287'"></span>
                    <span class="dot" style="background:#ED4245" onclick="document.getElementById('colorInput').value='#ED4245'"></span>
                    <span class="dot" style="background:#FEE75C" onclick="document.getElementById('colorInput').value='#FEE75C'"></span>
                    <span class="dot" style="background:#EB459E" onclick="document.getElementById('colorInput').value='#EB459E'"></span>
                    <span class="dot" style="background:#5865F2" onclick="document.getElementById('colorInput').value='#5865F2'"></span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Boas-Vindas -->
            <div class="panel-box">
              <div class="panel-title">👋 Boas-Vindas</div>
              <div class="panel-sub">Mensagem automática enviada ao entrar novos membros.</div>

              <div class="form-stack">
                <label class="toggle-item">
                  <div><strong>Ativar Boas-Vindas</strong></div>
                  <input type="checkbox" name="welcomeEnabled"${welcome.enabled ? ' checked' : ''}>
                </label>

                <div class="field">
                  <label>Canal</label>
                  <select name="welcomeChannelId">${optionList(channels, welcome.channelId ?? '', 'Selecione um canal')}</select>
                </div>

                <div class="field">
                  <label>Mensagem</label>
                  <textarea name="welcomeMessage" rows="3" maxlength="2000">${escapeHtml(welcome.message ?? '')}</textarea>
                </div>

                <div class="field">
                  <label>URL Imagem Embed (opcional)</label>
                  <input type="url" name="welcomeImageUrl" value="${escapeHtml(welcome.imageUrl ?? '')}">
                </div>
              </div>
            </div>

            <!-- Level UP -->
            <div class="panel-box">
              <div class="panel-title">⭐ Level UP & XP</div>
              <div class="panel-sub">Premia membros ativos nos canais de texto.</div>

              <div class="form-stack">
                <label class="toggle-item">
                  <div><strong>Ativar Nivelamento XP</strong></div>
                  <input type="checkbox" name="levelEnabled"${levelSystem.enabled ? ' checked' : ''}>
                </label>

                <div class="field">
                  <label>Canal de anúncio</label>
                  <select name="levelUpChannelId">${optionList(channels, levelSystem.announceChannelId ?? '', 'Mesmo canal da mensagem')}</select>
                </div>

                <div class="field">
                  <label>Mensagem</label>
                  <input type="text" name="levelUpMessage" value="${escapeHtml(levelSystem.levelUpMessage ?? '🎉 Parabéns {user}! Você subiu para o Nível {level}! 🚀')}">
                </div>

                <div class="field">
                  <label>URL Imagem Level UP (opcional)</label>
                  <input type="url" name="levelUpImageUrl" value="${escapeHtml(levelSystem.imageUrl ?? '')}">
                </div>
              </div>
            </div>

            <!-- Tickets -->
            <div class="panel-box">
              <div class="panel-title">🎫 Sistema de Tickets</div>
              <div class="panel-sub">Atendimento automatizado com IA e avaliações por DM.</div>

              <div class="form-stack">
                <label class="toggle-item">
                  <div><strong>Ativar Módulo de Tickets</strong></div>
                  <input type="checkbox" name="ticketEnabled"${ticket.enabled ? ' checked' : ''}>
                </label>

                <label class="toggle-item">
                  <div><strong>IA Atendente Instantânea</strong></div>
                  <input type="checkbox" name="ticketAiEnabled"${ticket.aiEnabled !== false ? ' checked' : ''}>
                </label>

                <div class="field">
                  <label>Cargo de Suporte</label>
                  <select name="ticketSupportRoleId">${supportRoleOptions}</select>
                </div>

                <div class="field">
                  <label>Canal de logs encerrados</label>
                  <select name="ticketLogsChannelId">${optionList(channels, ticket.logsChannelId ?? '', 'Selecione um canal')}</select>
                </div>

                <div class="field">
                  <label>Canal de avaliações (Feedbacks 1-5 estrelas)</label>
                  <select name="ticketFeedbackChannelId">${optionList(channels, ticket.feedbackChannelId ?? '', 'Selecione um canal')}</select>
                </div>

                <div class="field">
                  <label>URL Imagem Painel Ticket (opcional)</label>
                  <input type="url" name="ticketImageUrl" value="${escapeHtml(ticket.imageUrl ?? '')}">
                </div>

                <div class="field">
                  <label>URL Imagem DM Avaliação (opcional)</label>
                  <input type="url" name="ticketRatingImageUrl" value="${escapeHtml(ticket.ratingImageUrl ?? '')}">
                </div>
              </div>
            </div>

            <!-- Comandos -->
            <div class="panel-box">
              <div class="panel-title">⚡ Gerenciador de Comandos Slash</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:12px">
                <input type="hidden" name="command_settings_present" value="1">
                ${commands.map((command) => commandToggle(command.key, command.data.toJSON().description, settings)).join('')}
              </div>
            </div>

            <button class="btn-pill btn-cyan" style="width:100%;padding:12px;font-size:0.95rem" type="submit">💾 Salvar Alterações</button>
          </form>
        </div>

        <!-- Sidebar Direita -->
        <div style="display:flex;flex-direction:column;gap:18px">
          <!-- Presets -->
          <div class="panel-box">
            <div class="panel-title">✨ Mensagens Prontas</div>
            <form method="post" action="/dashboard/guild/${escapeHtml(guild.id)}/preset" class="form-stack">
              <input type="hidden" name="_csrf" value="${escapeHtml(csrfToken)}">
              <div class="field">
                <label>Modelo</label>
                <select name="presetType" required>
                  <option value="rules">📜 Termos & Regras</option>
                  ${options.user.id === env.VERIFICATION_OWNER_ID ? '<option value="verify">🔐 Painel de Verificação</option>' : ''}
                  <option value="level">⭐ Level UP & XP</option>
                  <option value="ticket">🎫 Central de Tickets</option>
                </select>
              </div>
              <div class="field">
                <label>Canal</label>
                <select name="channelId" required>${optionList(channels, '', 'Selecione um canal')}</select>
              </div>
              <button class="btn-pill btn-cyan" style="width:100%" type="submit">Publicar Preset</button>
            </form>
          </div>

          <!-- Embed Customizada -->
          <div class="panel-box">
            <div class="panel-title">📢 Enviar Embed</div>
            <form method="post" action="/dashboard/guild/${escapeHtml(guild.id)}/embed" class="form-stack">
              <input type="hidden" name="_csrf" value="${escapeHtml(csrfToken)}">
              <div class="field"><label>Canal</label><select name="channelId" required>${optionList(channels, '', 'Selecione um canal')}</select></div>
              <div class="field"><label>Título</label><input type="text" name="title" required placeholder="Título..."></div>
              <div class="field"><label>Descrição</label><textarea name="description" rows="3" required placeholder="Mensagem..."></textarea></div>
              <div class="field"><label>Cor</label><input type="color" name="color" value="${escapeHtml(settings.defaultEmbedColor ?? '#9CDF05')}"></div>
              <div class="field"><label>Rodapé</label><input type="text" name="footer"></div>
              <div class="field"><label>URL Imagem</label><input type="url" name="imageUrl"></div>
              <button class="btn-pill btn-purple" style="width:100%" type="submit">Enviar Embed</button>
            </form>
          </div>
        </div>
      </div>`,
  });
}

export function economyView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  guildId: string;
  guildName: string;
  leaderboard: Array<EconomyProfile & { username: string }>;
  totalCoins: number;
  totalUsers: number;
  flash?: FlashMessage;
}): string {
  const rows = options.leaderboard.length
    ? options.leaderboard
        .map((p, i) => {
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
          return `<div class="toggle-item" style="margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:12px">
              <span style="font-weight:900;font-size:1.05rem">${medal}</span>
              <strong>${escapeHtml(p.username)}</strong>
            </div>
            <span style="color:var(--primary);font-weight:800">🪙 ${p.balance.toLocaleString('pt-BR')} RoxyCoins</span>
          </div>`;
        })
        .join('')
    : '<div class="panel-box" style="text-align:center;padding:32px"><p style="color:var(--muted)">Nenhum saldo de RoxyCoins registrado.</p></div>';

  return layout({
    title: `Economia · ${options.guildName}`,
    user: options.user,
    csrfToken: options.csrfToken,
    guildId: options.guildId,
    guildName: options.guildName,
    activePage: 'economy',
    content: `
      ${flashHtml(options.flash)}
      <div class="title-row">
        <div>
          <div style="font-size:0.8rem;color:var(--muted)"><a href="/dashboard">Servidores</a> / <a href="/dashboard/guild/${escapeHtml(options.guildId)}">${escapeHtml(options.guildName)}</a> / <span>RoxyCoins</span></div>
          <h1>🪙 Ranking de RoxyCoins</h1>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
        <div class="panel-box">
          <div style="font-size:0.78rem;color:var(--muted)">CIRCULAÇÃO TOTAL</div>
          <h2 style="font-size:1.6rem;color:var(--primary);margin-top:4px">🪙 ${options.totalCoins.toLocaleString('pt-BR')}</h2>
        </div>
        <div class="panel-box">
          <div style="font-size:0.78rem;color:var(--muted)">MEMBROS COM SALDO</div>
          <h2 style="font-size:1.6rem;margin-top:4px">👥 ${options.totalUsers}</h2>
        </div>
      </div>

      <div class="panel-box">
        <div class="panel-title">🏆 Leaderboard dos Mais Ricos</div>
        ${rows}
      </div>`,
  });
}

export function ticketListView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  guildId: string;
  guildName: string;
  tickets: TicketData[];
  flash?: FlashMessage;
}): string {
  const ticketRows = options.tickets.length
    ? options.tickets
        .map((t) => {
          const statusTag =
            t.status === 'open'
              ? '<span style="color:var(--cyan);font-weight:800;font-size:0.8rem">🟢 Aberto</span>'
              : t.status === 'claimed'
                ? '<span style="color:var(--yellow);font-weight:800;font-size:0.8rem">🟡 Em Atendimento</span>'
                : '<span style="color:var(--muted);font-size:0.8rem">🔴 Fechado</span>';

          return `<div class="toggle-item" style="margin-bottom:8px">
            <div>
              <strong>Ticket de ${escapeHtml(t.username)}</strong>
              <div style="font-size:0.8rem;color:var(--muted)">Motivo: ${escapeHtml(t.reason || 'Sem motivo')}</div>
            </div>
            <div style="display:flex;align-items:center;gap:12px">
              ${statusTag}
              <a class="btn-pill btn-purple" style="padding:4px 12px;font-size:0.78rem" href="/dashboard/guild/${escapeHtml(options.guildId)}/tickets/${escapeHtml(t.id)}">Transcript</a>
            </div>
          </div>`;
        })
        .join('')
    : '<div class="panel-box" style="text-align:center;padding:32px"><p style="color:var(--muted)">Nenhum ticket registrado ainda.</p></div>';

  return layout({
    title: `Tickets · ${options.guildName}`,
    user: options.user,
    csrfToken: options.csrfToken,
    guildId: options.guildId,
    guildName: options.guildName,
    activePage: 'tickets',
    content: `
      ${flashHtml(options.flash)}
      <div class="title-row">
        <div>
          <div style="font-size:0.8rem;color:var(--muted)"><a href="/dashboard">Servidores</a> / <a href="/dashboard/guild/${escapeHtml(options.guildId)}">${escapeHtml(options.guildName)}</a> / <span>Tickets</span></div>
          <h1>🎫 Central de Tickets</h1>
        </div>
      </div>

      <div class="panel-box">
        <div class="panel-title">📄 Histórico de Atendimentos</div>
        ${ticketRows}
      </div>`,
  });
}

export function ticketTranscriptView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  guildId: string;
  guildName: string;
  ticket: TicketData;
}): string {
  const { ticket } = options;

  const messagesHtml = ticket.transcript.length
    ? ticket.transcript
        .map(
          (m) => `<div style="padding:10px 14px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px">
              <strong>${escapeHtml(m.authorTag)}</strong>
              <small style="color:var(--muted)">${new Date(m.timestamp).toLocaleString('pt-BR')}</small>
            </div>
            <div style="font-size:0.88rem">${escapeHtml(m.content)}</div>
          </div>`,
        )
        .join('')
    : '<p style="color:var(--muted)">Nenhuma mensagem no transcript.</p>';

  return layout({
    title: `Transcript #${ticket.id.slice(0, 8)}`,
    user: options.user,
    csrfToken: options.csrfToken,
    guildId: options.guildId,
    guildName: options.guildName,
    activePage: 'tickets',
    content: `
      <div class="title-row">
        <div>
          <div style="font-size:0.8rem;color:var(--muted)"><a href="/dashboard">Servidores</a> / <a href="/dashboard/guild/${escapeHtml(options.guildId)}/tickets">Tickets</a> / <span>Transcript</span></div>
          <h1>📄 Transcript #${escapeHtml(ticket.id.slice(0, 8).toUpperCase())}</h1>
        </div>
      </div>

      <div class="panel-box">
        <div class="panel-title">Cliente: ${escapeHtml(ticket.username)}</div>
        <div class="panel-sub">Motivo: ${escapeHtml(ticket.reason)}</div>
        <div style="margin-top:16px">${messagesHtml}</div>
      </div>`,
  });
}

export function verificationView(options: {
  user: DiscordOAuthUser;
  csrfToken: string;
  guildId: string;
  guildName: string;
  channels: Array<{ id: string; name: string }>;
  verifiedUsers: VerifiedUser[];
  availableGuilds: DiscordOAuthGuild[];
  verifyUrl: string;
  flash?: FlashMessage;
}): string {
  const targetGuildOptions = [
    '<option value="">Selecione um servidor de destino</option>',
    ...options.availableGuilds.map(
      (g) => `<option value="${escapeHtml(g.id)}">${escapeHtml(g.name)}</option>`,
    ),
  ].join('');

  const userRows = options.verifiedUsers.length
    ? options.verifiedUsers
        .map(
          (u) => `<div class="toggle-item" style="margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:10px">
              <img src="${escapeHtml(u.avatar ? `https://cdn.discordapp.com/avatars/${u.userId}/${u.avatar}.png?size=64` : 'https://cdn.discordapp.com/embed/avatars/0.png')}" style="width:28px;height:28px;border-radius:50%">
              <div>
                <strong>${escapeHtml(u.username)}</strong>
                <small style="color:var(--muted);display:block;font-size:0.75rem">ID: ${escapeHtml(u.userId)}</small>
              </div>
            </div>
            <small style="color:var(--muted)">${new Date(u.verifiedAt).toLocaleDateString('pt-BR')}</small>
          </div>`,
        )
        .join('')
    : '<p style="color:var(--muted)">Nenhum membro verificado registrado.</p>';

  return layout({
    title: `Verificação · ${options.guildName}`,
    user: options.user,
    csrfToken: options.csrfToken,
    guildId: options.guildId,
    guildName: options.guildName,
    activePage: 'verification',
    content: `
      ${flashHtml(options.flash)}
      <div class="title-row">
        <div>
          <div style="font-size:0.8rem;color:var(--muted)"><a href="/dashboard">Servidores</a> / <a href="/dashboard/guild/${escapeHtml(options.guildId)}">${escapeHtml(options.guildName)}</a> / <span>Verificação & Migração</span></div>
          <h1>🔐 Verificação & Migração</h1>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">
        <div class="panel-box">
          <div class="panel-title">📢 Enviar Painel de Verificação</div>
          <form method="post" action="/dashboard/guild/${escapeHtml(options.guildId)}/verification/panel" class="form-stack">
            <input type="hidden" name="_csrf" value="${escapeHtml(options.csrfToken)}">
            <div class="field">
              <label>Canal</label>
              <select name="channelId" required>${optionList(options.channels, '', 'Selecione um canal')}</select>
            </div>
            <button class="btn-pill btn-cyan" style="width:100%" type="submit">Enviar Painel</button>
          </form>
        </div>

        <div class="panel-box">
          <div class="panel-title">🚀 Migrar / Puxar Membros</div>
          <form method="post" action="/dashboard/guild/${escapeHtml(options.guildId)}/verification/migrate" class="form-stack">
            <input type="hidden" name="_csrf" value="${escapeHtml(options.csrfToken)}">
            <div class="field">
              <label>Servidor Alvo</label>
              <select name="targetGuildId" required>${targetGuildOptions}</select>
            </div>
            <button class="btn-pill btn-yellow" style="width:100%" type="submit">🚀 Iniciar Migração</button>
          </form>
        </div>
      </div>

      <div class="panel-box">
        <div class="panel-title">📋 Membros Verificados (${options.verifiedUsers.length})</div>
        ${userRows}
      </div>`,
  });
}

export function verificationSuccessView(options: { user?: DiscordOAuthUser }): string {
  return layout({
    title: 'Verificação Concluída',
    ...(options.user ? { user: options.user } : {}),
    content: `
      <div class="panel-box" style="max-width:420px;margin:60px auto;text-align:center;padding:40px">
        <img src="/assets/mascot.png" alt="Mascote Roxy" style="width:64px;height:64px;border-radius:50%;border:2px solid var(--primary);box-shadow:0 0 20px var(--primary-glow);margin-bottom:14px">
        <h1 style="font-size:1.6rem;margin-bottom:8px">Conta Verificada com Sucesso!</h1>
        <p style="color:var(--muted);font-size:0.86rem;margin-bottom:20px">Sua conta do Discord foi autenticada. Você já pode retornar ao Discord.</p>
        <a class="btn-pill btn-cyan" href="/">Voltar à Página Inicial</a>
      </div>`,
  });
}

export function errorView(options: {
  status: number;
  message: string;
  user?: DiscordOAuthUser;
  csrfToken?: string;
}): string {
  return layout({
    title: `Erro ${options.status}`,
    ...(options.user ? { user: options.user } : {}),
    ...(options.csrfToken ? { csrfToken: options.csrfToken } : {}),
    content: `
      <div class="panel-box" style="max-width:420px;margin:60px auto;text-align:center;padding:36px">
        <span style="font-size:2.8rem">⚠️</span>
        <h1 style="font-size:1.8rem;margin:10px 0 6px">${options.status}</h1>
        <p style="color:var(--muted);font-size:0.86rem;margin-bottom:20px">${escapeHtml(options.message)}</p>
        <a class="btn-pill btn-cyan" href="/dashboard">Voltar ao Dashboard</a>
      </div>`,
  });
}
