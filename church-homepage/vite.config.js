import { join } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
const fileFor = (path) => (path === '404' ? '404.html' : join(path, 'index.html'));

/**
 * src/render.js가 만드는 페이지를 Vite에 연결합니다.
 * 개발 서버는 요청마다 새로 그리고, 빌드는 모든 주소를 HTML 파일로 저장합니다.
 */
function pages() {
  const html = new Map();
  return {
    name: 'church-pages',
    async config(_, { command, isPreview }) {
      if (command !== 'build' || isPreview) return undefined;
      const { routes } = await import('./src/render.js');
      for (const [path, render] of routes()) html.set(join(root, fileFor(path)), render());
      return { build: { rollupOptions: { input: [...html.keys()] } } };
    },
    resolveId: (id) => (html.has(id) ? id : null),
    load: (id) => html.get(id) ?? null,
    configureServer(server) {
      server.watcher.add(join(root, 'content'));
      const reload = (file) => {
        if (/\/(content\/|src\/(render|site)\.js)/.test(file)) server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', reload);
      return () => server.middlewares.use(async (request, response, next) => {
        try {
          const path = decodeURI(request.originalUrl.split('?')[0]).replace(/^\/|\/$/g, '');
          const { routes } = await server.ssrLoadModule('/src/render.js');
          const all = routes();
          const render = all.get(path) ?? all.get('404');
          response.statusCode = all.has(path) ? 200 : 404;
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(await server.transformIndexHtml(request.originalUrl, render()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({ appType: 'mpa', plugins: [pages()], server: { port: 5177 } });
