import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN é obrigatório.'),
  DISCORD_CLIENT_ID: z.string().regex(/^\d+$/, 'DISCORD_CLIENT_ID inválido.').optional().or(z.literal('')),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  REGISTER_COMMANDS_ON_START: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  VERIFICATION_OWNER_ID: z.string().regex(/^\d+$/).optional().or(z.literal('')),
  DEV_GUILD_ID: z.string().regex(/^\d+$/).optional().or(z.literal('')),
});

const dashboardSchema = z.object({
  DISCORD_CLIENT_ID: z.string().regex(/^\d+$/, 'DISCORD_CLIENT_ID inválido.'),
  DISCORD_CLIENT_SECRET: z.string().min(1, 'DISCORD_CLIENT_SECRET é obrigatório.'),
  DISCORD_REDIRECT_URI: z.url({ protocol: /^https?$/ }).transform((value) => {
    const url = new URL(value);
    if (url.pathname === '/auth/callback') url.pathname = '/auth/discord/callback';
    return url.href;
  }).refine((value) => {
    const url = new URL(value);
    return url.pathname === '/auth/discord/callback' && !url.search && !url.hash && !url.username && !url.password;
  }, 'DISCORD_REDIRECT_URI precisa terminar em /auth/discord/callback.'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET precisa ter ao menos 32 caracteres.'),
});

function readEnv<T>(schema: z.ZodType<T>): T {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Configuração de ambiente inválida.');
    console.error(z.prettifyError(parsed.error));
    process.exit(1);
  }
  return parsed.data;
}

export const env = readEnv(envSchema);
export const dashboardEnv = process.argv.includes('--dashboard') || process.env.DASHBOARD_ENABLED === 'true'
  ? readEnv(dashboardSchema)
  : undefined;
