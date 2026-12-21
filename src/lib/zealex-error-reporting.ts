export function reportZealexError(error: unknown, context: Record<string, unknown> = {}) {
  console.error("[ZealexError]", error, context);
}