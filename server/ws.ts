import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { eventBus, type LiveEventPayload } from './eventBus.ts';
import { verifyToken } from './security.ts';
import { store } from './store.ts';

export function attachWsServer(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url ?? '';
    if (!reqUrl.startsWith('/ws')) {
      return;
    }

    try {
      const parsed = new URL(reqUrl, 'http://localhost');
      const channel = (parsed.searchParams.get('channel') ?? 'autopilot') as 'autopilot' | 'gamelab';
      const id = parsed.searchParams.get('id') ?? parsed.searchParams.get('runId') ?? '';
      const token = parsed.searchParams.get('token') ?? '';

      const payload = verifyToken(token);
      if (!payload || !id) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      // Verify ownership
      if (channel === 'autopilot') {
        const run = store.getAutopilotRun(id);
        if (!run || !store.getProject(run.projectId, payload.sub)) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      } else if (channel === 'gamelab') {
        const session = store.getGameLabSession(id);
        if (!session || !store.getProject(session.projectId, payload.sub)) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, { channel, id });
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, meta: { channel: 'autopilot' | 'gamelab'; id: string }) => {
    const topic = `${meta.channel}:${meta.id}`;
    const listener = (evt: LiveEventPayload) => {
      if (ws.readyState !== ws.OPEN) return;
      if (meta.channel === 'autopilot') {
        const latestRun = store.getAutopilotRun(meta.id);
        ws.send(JSON.stringify({ ...evt, run: latestRun }));
      } else {
        const latestSession = store.getGameLabSession(meta.id);
        ws.send(JSON.stringify({ ...evt, session: latestSession }));
      }
    };

    eventBus.on(topic, listener);
    if (meta.channel === 'autopilot') {
      const initialRun = store.getAutopilotRun(meta.id);
      ws.send(
        JSON.stringify({
          channel: meta.channel,
          id: meta.id,
          type: 'connected',
          data: initialRun ?? { ok: true },
          run: initialRun,
          timestamp: new Date().toISOString(),
        }),
      );
    } else {
      const initialSession = store.getGameLabSession(meta.id);
      ws.send(
        JSON.stringify({
          channel: meta.channel,
          id: meta.id,
          type: 'connected',
          data: { session: initialSession },
          session: initialSession,
          timestamp: new Date().toISOString(),
        }),
      );
    }

    ws.on('close', () => {
      eventBus.off(topic, listener);
    });
  });
}
