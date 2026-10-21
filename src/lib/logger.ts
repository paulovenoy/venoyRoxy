function serializeMeta(meta: unknown): string {
  if (meta === undefined) return '';
  if (meta instanceof Error) return ` ${meta.stack ?? meta.message}`;
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return ` ${String(meta)}`;
  }
}

export const logger = {
  info(message: string, meta?: unknown): void {
    console.log(`[INFO] ${new Date().toISOString()} ${message}${serializeMeta(meta)}`);
  },
  warn(message: string, meta?: unknown): void {
    console.warn(`[WARN] ${new Date().toISOString()} ${message}${serializeMeta(meta)}`);
  },
  error(message: string, meta?: unknown): void {
    console.error(`[ERROR] ${new Date().toISOString()} ${message}${serializeMeta(meta)}`);
  },
};
