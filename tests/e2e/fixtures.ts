import { test as base } from '@playwright/test';

type BlockedRequest = { method: string; url: string };

export const test = base.extend<{ blockedRequests: BlockedRequest[] }>({
  blockedRequests: [
    async ({ context, baseURL }, use, info) => {
      const local = new URL(baseURL!);
      const blocked: BlockedRequest[] = [];
      const isLocal = (url: URL) =>
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.port === local.port;

      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (['http:', 'https:'].includes(url.protocol) && isLocal(url)) return route.continue();
        blocked.push({ method: request.method(), url: url.href });
        await route.abort('blockedbyclient');
      });
      await context.routeWebSocket('**/*', (socket) => {
        const url = new URL(socket.url());
        if (isLocal(url)) return void socket.connectToServer();
        blocked.push({ method: 'WebSocket', url: url.href });
        void socket.close({ code: 1008, reason: 'Origem externa bloqueada' });
      });

      await use(blocked);
      if (blocked.length)
        await info.attach('requisições externas bloqueadas', {
          body: JSON.stringify(blocked, null, 2),
          contentType: 'application/json',
        });
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
export type { Page } from '@playwright/test';
