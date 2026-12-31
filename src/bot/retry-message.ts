export function retryMessage(availableAtMs: number): string {
  const timestamp = Math.ceil(availableAtMs / 1000);
  return `💙 Segura aí, você pode tentar de novo <t:${timestamp}:R>. 🔹`;
}
