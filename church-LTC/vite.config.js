import { defineConfig } from 'vite';
import { createLtcApi } from './functions/ltc.js';

/** 개발·미리보기 서버에서도 운영 Cloud Function과 똑같은 프록시 코드를 실행합니다. */
function ltcApi() {
  const api = createLtcApi({ onError: (error) => console.error('[ltc]', error.message) });
  const install = (server) => {
    server.middlewares.use(async (request, response, next) => {
      if (!request.url.startsWith('/api/ltc/')) return next();
      const result = await api(new URL(request.url, 'http://localhost'));
      response.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(result.body));
    });
  };
  return { name: 'ltc-api', configureServer: install, configurePreviewServer: install };
}

export default defineConfig({ plugins: [ltcApi()], server: { port: 5176 } });
