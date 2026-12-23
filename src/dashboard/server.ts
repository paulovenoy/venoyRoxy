import { roxyEmbedColor } from '../lib/brand.js';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  PermissionFlagsBits,
  PermissionsBitField,
  StringSelectMenuBuilder,
} from 'discord.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import type { ConfigStore } from '../config/store.js';
import type { ProductStore } from '../config/product-store.js';
import type { TicketStore } from '../config/ticket-store.js';
import type { KeyStore } from '../config/key-store.js';
import type { EconomyStore } from '../config/economy-store.js';
import type { LevelStore } from '../config/level-store.js';
import type { VerificationStore } from '../config/verification-store.js';
import { dashboardEnv, env as botEnv } from '../env.js';
import { logger } from '../lib/logger.js';
import { lookupRobloxProfile } from '../lib/roblox.js';
import { commandKeys, type DiscordOAuthGuild, type GuildSettings, type HexColor } from '../types.js';
import {
  addGuildMember,
  exchangeAuthorizationCode,
  fetchCurrentUser,
  fetchCurrentUserGuilds,
  refreshAuthorizationToken,
} from './discord-api.js';
import {
  csrfProtection,
  requireAuth,
  SessionManager,
  type FlashMessage,
} from './session.js';
import {
  dashboardView,
  economyView,
  errorView,
  guildView,
  homeView,
  robloxView,
  verificationConsentView,
  ticketListView,
  ticketTranscriptView,
  verificationSuccessView,
  verificationView,
  type DashboardGuildCard,
} from './views.js';

if (!dashboardEnv) throw new Error('Painel web desativado.');
const env = { ...botEnv, ...dashboardEnv };

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'A URL precisa usar HTTPS.');

const settingsSchema = z.object({
  welcomeChannelId: z.string().regex(/^\d+$/).or(z.literal('')),
  welcomeMessage: z.string().trim().min(1).max(2000),
  welcomeImageUrl: optionalHttpsUrl,
  welcomeThumbnailUrl: optionalHttpsUrl,
  logsChannelId: z.string().regex(/^\d+$/).or(z.literal('')),
  suggestionsChannelId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  autoRoleId: z.string().regex(/^\d+$/).or(z.literal('')),
  defaultEmbedColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  pixKey: z.string().trim().max(100).optional(),
  ticketSupportRoleId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  ticketLogsChannelId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  ticketFeedbackChannelId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  ticketCategoryId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  ticketType: z.enum(['buttons', 'dropdown']).optional(),
  ticketStartHour: z.coerce.number().min(0).max(23).optional(),
  ticketEndHour: z.coerce.number().min(0).max(23).optional(),
  ticketOutOfHoursMessage: z.string().trim().max(1000).optional(),
  ticketImageUrl: optionalHttpsUrl,
  ticketThumbnailUrl: optionalHttpsUrl,
  ticketRatingImageUrl: optionalHttpsUrl,
  ticketRatingThumbnailUrl: optionalHttpsUrl,
  levelUpChannelId: z.string().regex(/^\d+$/).or(z.literal('')).optional(),
  levelUpMessage: z.string().trim().max(1000).optional(),
  levelUpImageUrl: optionalHttpsUrl,
  levelUpThumbnailUrl: optionalHttpsUrl,
});

const embedSchema = z.object({
  channelId: z.string().regex(/^\d+$/),
  title: z.string().trim().min(1).max(256),
  description: z.string().trim().min(1).max(4000),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  footer: z.string().trim().max(2048),
  imageUrl: optionalHttpsUrl,
  thumbnailUrl: optionalHttpsUrl,
});

function p(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function hasManageGuild(guild: DiscordOAuthGuild): boolean {
  if (guild.owner) return true;
  if (!guild.permissions) return false;
  try {
    const permissions = BigInt(guild.permissions);
    const ADMIN = PermissionFlagsBits.Administrator; // 8n
    const MANAGE_GUILD = PermissionFlagsBits.ManageGuild; // 32n
    return (permissions & ADMIN) === ADMIN || (permissions & MANAGE_GUILD) === MANAGE_GUILD;
  } catch {
    return false;
  }
}

function buildInviteUrl(clientId: string, guildId?: string): string {
  const permissions = new PermissionsBitField([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers,
  ]).bitfield.toString();

  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('scope', 'bot applications.commands');
  url.searchParams.set('permissions', permissions);
  if (guildId) {
    url.searchParams.set('guild_id', guildId);
    url.searchParams.set('disable_guild_select', 'true');
  }
  return url.toString();
}

function consumeFlash(req: Request): FlashMessage | undefined {
  const flash = req.dashboardSession.flash;
  delete req.dashboardSession.flash;
  return flash;
}

function setFlash(req: Request, flash: FlashMessage): void {
  req.dashboardSession.flash = flash;
}

function spreadFlash(req: Request): { flash: FlashMessage } | Record<string, never> {
  const flash = consumeFlash(req);
  return flash ? { flash } : {};
}

async function ensureFreshAccessToken(req: Request): Promise<string> {
  const session = req.dashboardSession;
  if (!session.accessToken || !session.refreshToken || !session.tokenExpiresAt) {
    throw new Error('Sessão OAuth2 incompleta.');
  }
  if (session.tokenExpiresAt > Date.now() + 60_000) return session.accessToken;

  try {
    const tokens = await refreshAuthorizationToken({
      refreshToken: session.refreshToken,
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
    });
    session.accessToken = tokens.accessToken;
    session.refreshToken = tokens.refreshToken;
    session.tokenExpiresAt = Date.now() + tokens.expiresIn * 1000;
    return tokens.accessToken;
  } catch {
    delete session.accessToken;
    delete session.user;
    throw new Error('Sessão expirada. Faça login novamente.');
  }
}

async function updateSessionGuilds(req: Request): Promise<DiscordOAuthGuild[]> {
  const accessToken = await ensureFreshAccessToken(req);
  const guilds = await fetchCurrentUserGuilds(accessToken);
  req.dashboardSession.guilds = guilds;
  return guilds;
}

async function authorizeGuild(req: Request, guildId: string): Promise<DiscordOAuthGuild | null> {
  try {
    const guilds = await updateSessionGuilds(req);
    const oauthGuild = guilds.find((g) => g.id === guildId);
    return oauthGuild && hasManageGuild(oauthGuild) ? oauthGuild : null;
  } catch {
    return null;
  }
}

export function createDashboardServer(
  client: Client,
  store: ConfigStore,
  _productStore: ProductStore,
  ticketStore: TicketStore,
  _keyStore: KeyStore,
  economyStore: EconomyStore,
  _levelStore: LevelStore,
  verificationStore: VerificationStore,
) {
  const app = express();
  const sessions = new SessionManager(env.SESSION_SECRET, new URL(env.DISCORD_REDIRECT_URI).protocol === 'https:');

  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'https://cdn.discordapp.com', 'https:', 'data:'],
          styleSrcAttr: ["'unsafe-inline'"],
          upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
          scriptSrc: ["'none'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 500, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.use(express.urlencoded({ extended: false, inflate: false, limit: '100kb' }));
  app.use('/assets', express.static(join(process.cwd(), 'public'), { maxAge: '1h' }));

  app.get('/health', (_req, res) => {
    const discordReady = client.isReady();
    res.status(discordReady ? 200 : 503).json({ ok: discordReady, discordReady });
  });

  app.use(sessions.middleware());
  app.use((_, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  app.get('/', (req, res) => {
    res.send(homeView({
      ...(req.dashboardSession.user ? { user: req.dashboardSession.user } : {}),
      csrfToken: req.dashboardSession.csrfToken,
      discordReady: client.isReady(),
      inviteUrl: buildInviteUrl(env.DISCORD_CLIENT_ID),
    }));
  });

  app.get('/login', (req, res) => {
    const state = randomBytes(24).toString('hex');
    req.dashboardSession.oauthState = state;
    const url = new URL('https://discord.com/oauth2/authorize');
    url.searchParams.set('client_id', env.DISCORD_CLIENT_ID);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('redirect_uri', env.DISCORD_REDIRECT_URI);
    url.searchParams.set('scope', 'identify guilds');
    url.searchParams.set('state', state);
    res.redirect(url.toString());
  });

  app.get('/auth/discord/callback', async (req, res) => {
    try {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      if (!code || !state || state !== req.dashboardSession.oauthState) {
        res.status(400).send(errorView({ status: 400, message: 'Resposta OAuth2 inválida ou expirada.', csrfToken: req.dashboardSession.csrfToken }));
        return;
      }
      delete req.dashboardSession.oauthState;
      const tokens = await exchangeAuthorizationCode({ code, clientId: env.DISCORD_CLIENT_ID, clientSecret: env.DISCORD_CLIENT_SECRET, redirectUri: env.DISCORD_REDIRECT_URI });
      const [user, guilds] = await Promise.all([fetchCurrentUser(tokens.accessToken), fetchCurrentUserGuilds(tokens.accessToken)]);
      const afterLogin = req.dashboardSession.afterLogin ?? '/dashboard';
      sessions.rotate(req, res);
      req.dashboardSession.user = user;
      req.dashboardSession.guilds = guilds;
      req.dashboardSession.accessToken = tokens.accessToken;
      req.dashboardSession.refreshToken = tokens.refreshToken;
      req.dashboardSession.tokenExpiresAt = Date.now() + tokens.expiresIn * 1000;
      res.redirect(afterLogin);
    } catch (error) {
      logger.error('Erro na autenticação OAuth2.', error);
      res.status(500).send(errorView({ status: 500, message: 'Falha ao autenticar com o Discord. Tente novamente.', csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── VERIFICAÇÃO DE CONTA OAUTH2 (PARA MEMBROS) ───
  app.get('/verify', (req, res) => {
    if (!env.VERIFICATION_OWNER_ID) { res.status(404).send('Verificação de membros desativada.'); return; }
    res.send(verificationConsentView(req.dashboardSession.csrfToken));
  });

  app.post('/verify', csrfProtection, (req, res) => {
    if (!env.VERIFICATION_OWNER_ID) { res.status(404).send('Verificação de membros desativada.'); return; }
    const state = randomBytes(24).toString('hex');
    req.dashboardSession.verifyState = state;
    const verifyRedirect = env.DISCORD_REDIRECT_URI.replace('/auth/discord/callback', '/auth/verify/callback');
    const url = new URL('https://discord.com/oauth2/authorize');
    url.searchParams.set('client_id', env.DISCORD_CLIENT_ID);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('redirect_uri', verifyRedirect);
    url.searchParams.set('scope', 'identify guilds.join');
    url.searchParams.set('state', state);
    res.redirect(url.toString());
  });

  app.get('/auth/verify/callback', async (req, res) => {
    if (!env.VERIFICATION_OWNER_ID) { res.status(404).send('Verificação de membros desativada.'); return; }
    try {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const verifyRedirect = env.DISCORD_REDIRECT_URI.replace('/auth/discord/callback', '/auth/verify/callback');
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      if (!code || !state || state !== req.dashboardSession.verifyState) {
        res.status(400).send(errorView({ status: 400, message: 'Resposta de verificação inválida.', csrfToken: req.dashboardSession.csrfToken }));
        return;
      }
      delete req.dashboardSession.verifyState;
      const tokens = await exchangeAuthorizationCode({
        code,
        clientId: env.DISCORD_CLIENT_ID,
        clientSecret: env.DISCORD_CLIENT_SECRET,
        redirectUri: verifyRedirect,
      });
      const user = await fetchCurrentUser(tokens.accessToken);

      await verificationStore.saveUser({
        userId: user.id,
        username: user.global_name || user.username,
        globalName: user.global_name,
        avatar: user.avatar,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: Date.now() + tokens.expiresIn * 1000,
        verifiedAt: new Date().toISOString(),
      });

      res.send(verificationSuccessView({ user }));
    } catch (error) {
      logger.error('Erro na verificação OAuth2 de membro.', error);
      res.status(500).send(errorView({ status: 500, message: 'Falha ao concluir a verificação.', csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  app.post('/logout', csrfProtection, (req, res) => { sessions.destroy(req, res); res.redirect('/'); });

  // ─── DASHBOARD (APENAS SERVIDORES QUE O USUÁRIO TEM PERMISSÃO) ───
  app.get('/dashboard', requireAuth, async (req, res) => {
    try {
      const guilds = (await updateSessionGuilds(req)).filter(hasManageGuild);
      const cards: DashboardGuildCard[] = guilds.map((guild) => ({
        guild,
        botInstalled: client.guilds.cache.has(guild.id),
        inviteUrl: buildInviteUrl(env.DISCORD_CLIENT_ID, guild.id),
      }));

      res.send(dashboardView({
        user: req.dashboardSession.user!,
        csrfToken: req.dashboardSession.csrfToken,
        guilds: cards,
        ...spreadFlash(req),
      }));
    } catch (error) {
      logger.error('Erro ao abrir o dashboard.', error);
      res.redirect('/login');
    }
  });

  app.get('/dashboard/roblox', requireAuth, (req, res) => {
    res.send(robloxView({ user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
  });

  app.post('/dashboard/roblox', requireAuth, csrfProtection, rateLimit({
    windowMs: 60_000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
    message: 'Você fez muitas consultas. Aguarde um minuto e tente novamente.',
  }), async (req, res) => {
    const query = p(req.body.perfil).slice(0, 181);
    const result = query.length <= 180 ? await lookupRobloxProfile(query) : { status: 'invalid' as const };
    res.send(robloxView({
      user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken, query, result,
    }));
  });

  // ─── GUILD SETTINGS ───
  app.get('/dashboard/guild/:guildId', requireAuth, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) {
        res.status(403).send(errorView({ status: 403, message: 'Você não possui permissão para gerenciar este servidor.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
        return;
      }
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      if (!guild) { setFlash(req, { type: 'error', text: 'Adicione a Roxy ao servidor antes de abrir as configurações.' }); res.redirect('/dashboard'); return; }

      await Promise.all([
        guild.channels.fetch().catch(() => null),
        guild.roles.fetch().catch(() => null),
        guild.members.fetchMe().catch(() => null),
      ]);
      const botMember = guild.members.me;
      const channels = guild.channels.cache
        ? guild.channels.cache
            .filter((ch) => Boolean(ch) && (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement))
            .sort((a, b) => ('position' in a && 'position' in b ? (a.position as number) - (b.position as number) : 0))
            .map((ch) => ({ id: ch.id, name: ch.name }))
        : [];
      const roles = guild.roles.cache
        ? guild.roles.cache
            .filter((role) => Boolean(role) && role.id !== guild.id && !role.managed && Boolean(botMember) && role.position < botMember!.roles.highest.position)
            .sort((a, b) => b.position - a.position)
            .map((role) => role)
        : [];

      res.send(guildView({ user: req.dashboardSession.user!, data: { guild, settings: store.get(guild.id), channels, roles, csrfToken: req.dashboardSession.csrfToken, ...spreadFlash(req) } }));
    } catch (error) {
      logger.error('Erro ao carregar configurações do servidor.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao carregar o servidor. Verifique as permissões do bot no Discord.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── SAVE SETTINGS ───
  app.post('/dashboard/guild/:guildId/settings', requireAuth, csrfProtection, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send('Sem permissão.'); return; }

      const parsed = settingsSchema.safeParse(req.body);
      if (!parsed.success) { setFlash(req, { type: 'error', text: 'Revise os campos e tente novamente.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }

      const welcomeEnabled = req.body.welcomeEnabled === 'on';
      const logsEnabled = req.body.logsEnabled === 'on';
      const antiInvite = req.body.antiInvite === 'on';
      const ticketEnabled = req.body.ticketEnabled === 'on';
      const ticketAiEnabled = req.body.ticketAiEnabled === 'on';
      const ticketScheduleEnabled = req.body.ticketScheduleEnabled === 'on';
      const levelEnabled = req.body.levelEnabled === 'on';

      if (welcomeEnabled && !parsed.data.welcomeChannelId) { setFlash(req, { type: 'error', text: 'Selecione um canal para as boas-vindas.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }
      if (logsEnabled && !parsed.data.logsChannelId) { setFlash(req, { type: 'error', text: 'Selecione um canal para os logs.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }

      const guild = await client.guilds.fetch(guildId).catch(() => null);
      if (!guild) { setFlash(req, { type: 'error', text: 'O bot não está neste servidor.' }); res.redirect('/dashboard'); return; }

      const currentSettings = store.get(guildId);
      await store.update(guildId, (current) => ({
        ...current,
        welcome: {
          enabled: welcomeEnabled,
          channelId: parsed.data.welcomeChannelId,
          message: parsed.data.welcomeMessage,
          imageUrl: parsed.data.welcomeImageUrl,
          thumbnailUrl: parsed.data.welcomeThumbnailUrl,
        },
        logs: { enabled: logsEnabled, channelId: parsed.data.logsChannelId },
        autoRoleId: parsed.data.autoRoleId,
        defaultEmbedColor: parsed.data.defaultEmbedColor.toUpperCase() as HexColor,
        embedColorCustomized: true,
        antiInvite,
        suggestionsChannelId: parsed.data.suggestionsChannelId ?? currentSettings.suggestionsChannelId,
        announcementChannelId: currentSettings.announcementChannelId,
        pixKey: parsed.data.pixKey ?? currentSettings.pixKey,
        levelSystem: {
          enabled: levelEnabled,
          announceChannelId: parsed.data.levelUpChannelId ?? currentSettings.levelSystem?.announceChannelId ?? '',
          levelUpMessage: parsed.data.levelUpMessage || currentSettings.levelSystem?.levelUpMessage || '🎉 Parabéns {user}! Você subiu para o **Nível {level}**! 🚀',
          imageUrl: parsed.data.levelUpImageUrl,
          thumbnailUrl: parsed.data.levelUpThumbnailUrl,
        },
        ticket: {
          enabled: ticketEnabled,
          categoryId: parsed.data.ticketCategoryId ?? currentSettings.ticket?.categoryId ?? '',
          supportRoleId: parsed.data.ticketSupportRoleId ?? currentSettings.ticket?.supportRoleId ?? '',
          logsChannelId: parsed.data.ticketLogsChannelId ?? currentSettings.ticket?.logsChannelId ?? '',
          feedbackChannelId: parsed.data.ticketFeedbackChannelId ?? currentSettings.ticket?.feedbackChannelId ?? '',
          type: parsed.data.ticketType ?? currentSettings.ticket?.type ?? 'buttons',
          aiEnabled: ticketAiEnabled,
          defaultMessages: currentSettings.ticket?.defaultMessages ?? [],
          scheduleEnabled: ticketScheduleEnabled,
          startHour: parsed.data.ticketStartHour ?? currentSettings.ticket?.startHour ?? 8,
          endHour: parsed.data.ticketEndHour ?? currentSettings.ticket?.endHour ?? 22,
          outOfHoursMessage: parsed.data.ticketOutOfHoursMessage || currentSettings.ticket?.outOfHoursMessage || '',
          dropdownOptions: currentSettings.ticket?.dropdownOptions ?? [],
          imageUrl: parsed.data.ticketImageUrl,
          thumbnailUrl: parsed.data.ticketThumbnailUrl,
          ratingImageUrl: parsed.data.ticketRatingImageUrl,
          ratingThumbnailUrl: parsed.data.ticketRatingThumbnailUrl,
        },
        commands: req.body.command_settings_present === '1'
          ? Object.fromEntries(commandKeys.map((key) => [key, req.body['command_' + key] === 'on'])) as GuildSettings['commands']
          : currentSettings.commands,
      }));

      setFlash(req, { type: 'success', text: 'Configurações salvas com sucesso.' });
      res.redirect(`/dashboard/guild/${guildId}`);
    } catch (error) {
      logger.error('Erro ao salvar configurações.', error);
      res.status(500).send(errorView({ status: 500, message: 'Ocorreu um erro ao salvar as configurações. Tente novamente.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── SEND PRESET MESSAGES ───
  app.post('/dashboard/guild/:guildId/preset', requireAuth, csrfProtection, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send('Sem permissão.'); return; }

      const channelId = p(req.body.channelId);
      const presetType = p(req.body.presetType);
      if (presetType === 'verify' && req.dashboardSession.user!.id !== env.VERIFICATION_OWNER_ID) {
        res.status(403).send('Funcionalidade restrita ao responsável pela verificação.'); return;
      }

      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const channel = await guild?.channels.fetch(channelId).catch(() => null);
      if (!guild || !channel || !channel.isTextBased() || !('send' in channel) || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) {
        setFlash(req, { type: 'error', text: 'Canal de destino inválido.' });
        res.redirect(`/dashboard/guild/${guildId}`);
        return;
      }

      const settings = store.get(guildId);
      const color = settings.defaultEmbedColor || roxyEmbedColor;

      if (presetType === 'rules') {
        const embed = new EmbedBuilder()
          .setColor(color)
          .setTitle('📜 Venoy | Termos & Regras do Servidor')
          .setDescription(
            `Bem-vindo(a) ao **${guild.name}**! Para manter nossa comunidade segura e agradável, siga nossas regras:\n\n` +
              `**1. Respeito Mútuo**: Trate todos os membros com educação. Discriminação, assédio e ofensas são proibidos.\n` +
              `**2. Sem Spam / Flood**: Evite enviar mensagens repetitivas, em caixa alta ou marcar membros desnecessariamente.\n` +
              `**3. Sem Divulgação**: Proibido convites de outros servidores Discord, links suspeitos ou propaganda não autorizada.\n` +
              `**4. Conteúdo Adequado**: Mantenha o conteúdo dos canais limpo e de acordo com a finalidade de cada sala.\n` +
              `**5. Suporte & Dúvidas**: Utilize o canal de atendimento para abrir um ticket com nossa equipe.\n\n` +
              `*Ao permanecer no servidor, você concorda com estes termos.*`,
          )
          .setFooter({ text: `${guild.name} • Diretrizes da Comunidade` })
          .setTimestamp();
        await channel.send({ embeds: [embed] });
      } else if (presetType === 'verify') {
        const embed = new EmbedBuilder()
          .setColor(color)
          .setTitle('🔐 Venoy | Sistema de Verificação de Conta')
          .setDescription(
            `Para acessar todos os canais do servidor **${guild.name}**, realize a verificação da sua conta no Discord.\n\n` +
              `Clique no botão abaixo para autorizar e obter acesso instantâneo ao servidor!`,
          )
          .setFooter({ text: 'Sistema de Segurança Venoy 2.0' })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setLabel('🔐 Verificar Conta no Discord')
            .setURL(`${env.DISCORD_REDIRECT_URI.replace('/auth/discord/callback', '/verify')}`),
        );
        await channel.send({ embeds: [embed], components: [row] });
      } else if (presetType === 'level') {
        const embed = new EmbedBuilder()
          .setColor(color)
          .setTitle('🎉 Venoy | Level UP & Nivelamento XP')
          .setDescription(
            `No **${guild.name}**, você ganha experiência (XP) simplesmente conversando nos canais de texto!\n\n` +
              `• **Como ganhar XP:** Envie mensagens nos canais (com cooldown de 60 segundos por ganho).\n` +
              `• **Comando /rank:** Veja seu cartão de nível atual, progresso de XP e posição.\n` +
              `• **Comando /top:** Veja o ranking dos membros mais ativos do servidor!`,
          )
          .setFooter({ text: 'Venoy Nivelamento System' })
          .setTimestamp();
        await channel.send({ embeds: [embed] });
      } else if (presetType === 'ticket') {
        const embed = new EmbedBuilder()
          .setColor(color)
          .setTitle('🎫 Venoy | Central de Atendimento & Suporte')
          .setDescription(
            `Precisa de ajuda da nossa equipe? Abra um ticket de suporte exclusivo!\n\n` +
              `• **Atendimento Automatizado com IA Roxy**\n` +
              `• **Criação de Call de Voz Privada no Ticket**\n` +
              `• **Suporte Técnico e Vendas**\n\n` +
              `Escolha uma opção no menu ou clique no botão abaixo para iniciar:`,
          )
          .setFooter({ text: 'Central de Suporte Venoy 2.0' })
          .setTimestamp();

        if (settings.ticket.type === 'dropdown') {
          const rawOptions = settings.ticket.dropdownOptions?.length
            ? settings.ticket.dropdownOptions
            : [
                { label: '❓ Suporte Geral', value: 'Suporte Geral', description: 'Dúvidas e ajuda geral no servidor' },
                { label: '🛒 Compras & Vendas', value: 'Compras & Vendas', description: 'Dúvidas sobre produtos, VIP e pagamentos' },
                { label: '🐛 Bug ou Erro', value: 'Bug ou Erro', description: 'Reportar falhas técnicas ou bugs' },
                { label: '💼 Outros Assuntos', value: 'Outros Assuntos', description: 'Assuntos não listados' },
              ];

          const selectOptions = rawOptions.map((opt) => ({
            label: opt.label,
            value: opt.value,
            description: opt.description,
            ...(opt.emoji ? { emoji: opt.emoji } : {}),
          }));

          const selectMenu = new StringSelectMenuBuilder()
            .setCustomId('ticket_select_category_trigger')
            .setPlaceholder('📂 Escolha a categoria do seu ticket...')
            .addOptions(selectOptions);

          const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu);
          await channel.send({ embeds: [embed], components: [row] });
        } else {
          const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId('ticket_open_panel_trigger')
              .setLabel('📩 Abrir Ticket')
              .setStyle(ButtonStyle.Success),
          );
          await channel.send({ embeds: [embed], components: [row] });
        }
      }

      setFlash(req, { type: 'success', text: 'Mensagem pronta enviada com sucesso!' });
      res.redirect(`/dashboard/guild/${guildId}`);
    } catch (error) {
      logger.error('Erro ao enviar mensagem pronta.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao enviar mensagem pronta.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── VERIFICATION & MEMBER MIGRATION PAGE ───
  app.get('/dashboard/guild/:guildId/verification', requireAuth, async (req, res) => {
    if (req.dashboardSession.user!.id !== env.VERIFICATION_OWNER_ID) { res.status(403).send('Funcionalidade restrita ao responsável pela verificação.'); return; }
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send(errorView({ status: 403, message: 'Sem permissão.' })); return; }
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      if (!guild) { res.redirect('/dashboard'); return; }

      await guild.channels.fetch().catch(() => null);
      const channels = guild.channels.cache
        ? guild.channels.cache
            .filter((ch) => Boolean(ch) && (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement))
            .map((ch) => ({ id: ch.id, name: ch.name }))
        : [];

      const sessionGuilds = req.dashboardSession.guilds ?? [];
      const availableGuilds = sessionGuilds.filter((g) => hasManageGuild(g) && client.guilds.cache.has(g.id));
      const verifyUrl = `${env.DISCORD_REDIRECT_URI.replace('/auth/discord/callback', '/verify')}`;

      res.send(
        verificationView({
          user: req.dashboardSession.user!,
          csrfToken: req.dashboardSession.csrfToken,
          guildId,
          guildName: guild.name,
          channels,
          verifiedUsers: verificationStore.listUsers(),
          availableGuilds,
          verifyUrl,
          ...spreadFlash(req),
        }),
      );
    } catch (error) {
      logger.error('Erro na rota de verificação.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao carregar a página de verificação.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  app.post('/dashboard/guild/:guildId/verification/panel', requireAuth, csrfProtection, async (req, res) => {
    if (req.dashboardSession.user!.id !== env.VERIFICATION_OWNER_ID) { res.status(403).send('Funcionalidade restrita ao responsável pela verificação.'); return; }
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send('Sem permissão.'); return; }
      const channelId = p(req.body.channelId);

      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const channel = await guild?.channels.fetch(channelId).catch(() => null);
      if (!guild || !channel || !channel.isTextBased() || !('send' in channel)) {
        setFlash(req, { type: 'error', text: 'Canal de destino inválido.' });
        res.redirect(`/dashboard/guild/${guildId}/verification`);
        return;
      }

      const settings = store.get(guildId);
      const verifyUrl = `${env.DISCORD_REDIRECT_URI.replace('/auth/discord/callback', '/verify')}`;

      const embed = new EmbedBuilder()
        .setColor(settings.defaultEmbedColor || roxyEmbedColor)
        .setTitle('🔐 Venoy | Painel de Verificação de Conta')
        .setDescription(
          `Bem-vindo(a) ao **${guild.name}**!\n\n` +
            `Para liberar seu acesso completo e sincronizar seus privilégios, clique no botão abaixo para conectar e verificar sua conta do Discord.\n\n` +
            `*O processo é rápido, seguro e automático.*`,
        )
        .setFooter({ text: 'Venoy Verification System 2.0' })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel('🔐 Verificar Minha Conta')
          .setURL(verifyUrl),
      );

      await channel.send({ embeds: [embed], components: [row] });
      setFlash(req, { type: 'success', text: `Painel de verificação enviado em #${channel.name}.` });
      res.redirect(`/dashboard/guild/${guildId}/verification`);
    } catch (error) {
      logger.error('Erro ao enviar painel de verificação.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao enviar painel de verificação.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  app.post('/dashboard/guild/:guildId/verification/migrate', requireAuth, csrfProtection, async (req, res) => {
    if (req.dashboardSession.user!.id !== env.VERIFICATION_OWNER_ID) { res.status(403).send('Funcionalidade restrita ao responsável pela verificação.'); return; }
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send('Sem permissão.'); return; }
      const targetGuildId = p(req.body.targetGuildId);

      if (!targetGuildId || !client.guilds.cache.has(targetGuildId) || !req.dashboardSession.guilds?.some((g) => g.id === targetGuildId && hasManageGuild(g))) {
        setFlash(req, { type: 'error', text: 'Servidor de destino inválido ou o bot não está nele.' });
        res.redirect(`/dashboard/guild/${guildId}/verification`);
        return;
      }

      const verifiedUsers = verificationStore.listUsers();
      if (verifiedUsers.length === 0) {
        setFlash(req, { type: 'error', text: 'Nenhum membro verificado encontrado para migrar.' });
        res.redirect(`/dashboard/guild/${guildId}/verification`);
        return;
      }

      let addedCount = 0;
      let alreadyCount = 0;
      let failedCount = 0;

      for (const u of verifiedUsers) {
        let userAccessToken = u.accessToken;

        // Se o token estiver expirado, tentar renovar via refresh_token
        if (u.expiresAt < Date.now()) {
          try {
            const refreshed = await refreshAuthorizationToken({
              refreshToken: u.refreshToken,
              clientId: env.DISCORD_CLIENT_ID,
              clientSecret: env.DISCORD_CLIENT_SECRET,
            });
            userAccessToken = refreshed.accessToken;
            await verificationStore.updateTokens(
              u.userId,
              refreshed.accessToken,
              refreshed.refreshToken,
              Date.now() + refreshed.expiresIn * 1000,
            );
          } catch {
            failedCount++;
            continue;
          }
        }

        const result = await addGuildMember({
          guildId: targetGuildId,
          userId: u.userId,
          botToken: env.DISCORD_TOKEN,
          userAccessToken,
        });

        if (result.added) addedCount++;
        else if (result.alreadyInGuild) alreadyCount++;
        else failedCount++;
      }

      const targetGuild = client.guilds.cache.get(targetGuildId);
      setFlash(req, {
        type: 'success',
        text: `Migração para "${targetGuild?.name ?? targetGuildId}" concluída! Adicionados: ${addedCount}, Já no servidor: ${alreadyCount}, Falhas: ${failedCount}.`,
      });
      res.redirect(`/dashboard/guild/${guildId}/verification`);
    } catch (error) {
      logger.error('Erro na migração de membros.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro durante a migração de membros.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── Send Embed ───
  app.post('/dashboard/guild/:guildId/embed', requireAuth, csrfProtection, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send('Sem permissão.'); return; }

      const parsed = embedSchema.safeParse(req.body);
      if (!parsed.success) { setFlash(req, { type: 'error', text: parsed.error.issues[0]?.message ?? 'Dados do embed inválidos.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }

      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const channel = await guild?.channels.fetch(parsed.data.channelId).catch(() => null);
      if (!guild || !channel || !channel.isTextBased() || !('send' in channel) || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) {
        setFlash(req, { type: 'error', text: 'Canal de destino inválido.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }

      const botMember = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));
      const perms = botMember ? channel.permissionsFor(botMember) : null;
      if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        setFlash(req, { type: 'error', text: 'O bot não possui permissão para enviar embeds nesse canal.' }); res.redirect(`/dashboard/guild/${guildId}`); return; }

      const embed = new EmbedBuilder().setColor(parsed.data.color as HexColor).setTitle(parsed.data.title).setDescription(parsed.data.description).setTimestamp();
      if (parsed.data.footer) embed.setFooter({ text: parsed.data.footer });
      if (parsed.data.imageUrl) embed.setImage(parsed.data.imageUrl);
      if (parsed.data.thumbnailUrl) embed.setThumbnail(parsed.data.thumbnailUrl);

      await channel.send({ embeds: [embed] });
      setFlash(req, { type: 'success', text: `Embed enviado em #${channel.name}.` });
      res.redirect(`/dashboard/guild/${guildId}`);
    } catch (error) {
      logger.error('Erro ao enviar embed.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao enviar a embed no canal.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── Economy (RoxyCoins) ───
  app.get('/dashboard/guild/:guildId/economy', requireAuth, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send(errorView({ status: 403, message: 'Sem permissão.' })); return; }
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      const leaderboard = economyStore.getLeaderboard(guildId, 15);
      const enriched = await Promise.all(leaderboard.map(async (prof) => {
        const user = await client.users.fetch(prof.userId).catch(() => null);
        return { ...prof, username: user?.tag ?? prof.userId };
      }));
      res.send(economyView({ user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken, guildId, guildName: guild?.name ?? guildId, leaderboard: enriched, totalCoins: leaderboard.reduce((s, x) => s + x.balance, 0), totalUsers: leaderboard.length, ...spreadFlash(req) }));
    } catch (error) {
      logger.error('Erro na rota de economia.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao carregar os dados de RoxyCoins.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── Tickets ───
  app.get('/dashboard/guild/:guildId/tickets', requireAuth, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      if (!guildId || !(await authorizeGuild(req, guildId))) { res.status(403).send(errorView({ status: 403, message: 'Sem permissão.' })); return; }
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      res.send(ticketListView({ user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken, guildId, guildName: guild?.name ?? guildId, tickets: ticketStore.listByGuild(guildId), ...spreadFlash(req) }));
    } catch (error) {
      logger.error('Erro na rota de tickets.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao carregar o histórico de tickets.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  app.get('/dashboard/guild/:guildId/tickets/:ticketId', requireAuth, async (req, res) => {
    try {
      const guildId = p(req.params.guildId);
      const ticketId = p(req.params.ticketId);
      if (!guildId || !ticketId || !(await authorizeGuild(req, guildId))) { res.status(403).send(errorView({ status: 403, message: 'Sem permissão.' })); return; }
      const ticket = ticketStore.getTicket(ticketId);
      if (!ticket || ticket.guildId !== guildId) { res.status(404).send(errorView({ status: 404, message: 'Ticket não encontrado.' })); return; }
      const guild = await client.guilds.fetch(guildId).catch(() => null);
      res.send(ticketTranscriptView({ user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken, guildId, guildName: guild?.name ?? guildId, ticket }));
    } catch (error) {
      logger.error('Erro ao visualizar transcript.', error);
      res.status(500).send(errorView({ status: 500, message: 'Erro ao carregar o transcript do ticket.', user: req.dashboardSession.user!, csrfToken: req.dashboardSession.csrfToken }));
    }
  });

  // ─── Error handlers ───
  app.use((req, res) => {
    res.status(404).send(errorView({ status: 404, message: 'Página não encontrada.', ...(req.dashboardSession.user ? { user: req.dashboardSession.user } : {}), csrfToken: req.dashboardSession.csrfToken }));
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    logger.error('Erro interno no servidor do dashboard.', error);
    res.status(500).send(errorView({ status: 500, message: 'Ocorreu um erro interno. Tente atualizar a página.', ...(req.dashboardSession?.user ? { user: req.dashboardSession.user } : {}), ...(req.dashboardSession ? { csrfToken: req.dashboardSession.csrfToken } : {}) }));
  });

  return app;
}
