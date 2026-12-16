import { defineConfig } from 'vite';

function localControlRelay() {
  const controlClients = new Set<any>();
  const gameClients = new Set<any>();
  let latestSettingsMessage: unknown = null;

  const sendEvent = (response: any, message: unknown): void => {
    if (response.destroyed || response.writableEnded) return;
    response.write(`data: ${JSON.stringify(message)}\n\n`);
  };

  const addEventClient = (response: any, clients: Set<any>, role: string): void => {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders?.();
    response.write('retry: 1500\n\n');
    sendEvent(response, { type: 'bridge:connected', payload: { role } });
    clients.add(response);
    response.on('close', () => clients.delete(response));
    response.on('error', () => clients.delete(response));
  };

  const broadcast = (clients: Set<any>, message: unknown): void => {
    for (const client of clients) {
      try {
        sendEvent(client, message);
      } catch {
        clients.delete(client);
      }
    }
  };

  const readJsonBody = (request: any, response: any, callback: (body: any) => void): void => {
    let raw = '';
    request.on('data', (chunk: any) => {
      raw += chunk.toString();
      if (raw.length > 2_000_000) {
        response.statusCode = 413;
        response.end('Payload terlalu besar.');
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        callback(JSON.parse(raw || '{}'));
      } catch {
        response.statusCode = 400;
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify({ ok: false, message: 'JSON tidak valid.' }));
      }
    });
  };

  return {
    name: 'mancing-malam-local-control-relay',
    configureServer(server: any) {
      server.middlewares.use((request: any, response: any, next: () => void) => {
        const pathname = new URL(request.url || '/', 'http://localhost').pathname;
        const method = String(request.method || 'GET').toUpperCase();

        if (method === 'GET' && pathname === '/control') {
          request.url = '/control.html';
          next();
          return;
        }

        if (method === 'GET' && pathname === '/__mancing/control-events') {
          addEventClient(response, controlClients, 'control-center');
          return;
        }

        if (method === 'GET' && pathname === '/__mancing/game-events') {
          addEventClient(response, gameClients, 'game');
          if (latestSettingsMessage) sendEvent(response, latestSettingsMessage);
          return;
        }

        if (method === 'POST' && pathname === '/__mancing/control-command') {
          readJsonBody(request, response, (message) => {
            if (!message || typeof message.type !== 'string') {
              response.statusCode = 400;
              response.end(JSON.stringify({ ok: false }));
              return;
            }
            if (message.type === 'settings:update') latestSettingsMessage = message;
            broadcast(gameClients, message);
            response.statusCode = 202;
            response.setHeader('Content-Type', 'application/json');
            response.end(JSON.stringify({ ok: true, gameClients: gameClients.size }));
          });
          return;
        }

        if (method === 'POST' && pathname === '/__mancing/game-state') {
          readJsonBody(request, response, (message) => {
            if (!message || typeof message.type !== 'string') {
              response.statusCode = 400;
              response.end(JSON.stringify({ ok: false }));
              return;
            }
            broadcast(controlClients, message);
            response.statusCode = 202;
            response.setHeader('Content-Type', 'application/json');
            response.end(JSON.stringify({ ok: true, controlClients: controlClients.size }));
          });
          return;
        }

        next();
      });

      const heartbeat = setInterval(() => {
        for (const client of [...controlClients, ...gameClients]) {
          if (client.destroyed || client.writableEnded) {
            controlClients.delete(client);
            gameClients.delete(client);
          } else {
            try {
              client.write(': ping\n\n');
            } catch {
              controlClients.delete(client);
              gameClients.delete(client);
            }
          }
        }
      }, 15000);

      server.httpServer?.once('close', () => clearInterval(heartbeat));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [localControlRelay()],
  server: {
    port: 5173,
    host: true,
    // Let TikTok LIVE Studio load the local app through a loopback hostname alias.
    allowedHosts: ['localtest.me'],
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: ['index.html', 'control.html'],
    },
  },
});
