import type { Response } from 'express';

const clientsByUser = new Map<string, Set<Response>>();

export function registerSseClient(userId: string, res: Response): void {
  let group = clientsByUser.get(userId);
  if (!group) {
    group = new Set();
    clientsByUser.set(userId, group);
  }
  group.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, userId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25_000);

  res.on('close', () => {
    clearInterval(keepAlive);
    const current = clientsByUser.get(userId);
    if (current) {
      current.delete(res);
      if (current.size === 0) clientsByUser.delete(userId);
    }
  });
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  const group = clientsByUser.get(userId);
  if (!group || group.size === 0) return;
  const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of group) {
    try {
      res.write(serialized);
    } catch {
      group.delete(res);
    }
  }
}

export function emitToUsers(userIds: string[], event: string, payload: unknown): void {
  const unique = new Set(userIds);
  for (const id of unique) {
    emitToUser(id, event, payload);
  }
}
