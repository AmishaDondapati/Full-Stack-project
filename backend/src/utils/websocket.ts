// ─── WebSocket broadcast utility ─────────────────────────────────────────────
// This module is imported by controllers to send real-time events.
// The actual wsClients registry lives in server.ts to avoid circular imports.

let _broadcastFn: ((userId: string, event: string, data: unknown) => void) | null = null;

export function registerBroadcast(fn: (userId: string, event: string, data: unknown) => void): void {
  _broadcastFn = fn;
}

export function broadcastToUser(userId: string, event: string, data: unknown): void {
  if (_broadcastFn) _broadcastFn(userId, event, data);
}
