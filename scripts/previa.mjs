// Serve a versão final em http://localhost:4300, para testar o modo offline e
// medir o Lighthouse. Use depois de `npm run build` (o `npm run previa` já faz os dois).
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const PASTA = resolve('dist/saldo/browser');
const PORTA = 4300;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
const COMPRIMIR = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);

createServer((pedido, resposta) => {
  const caminho = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
  let arquivo = resolve(join(PASTA, caminho));
  const dentro = arquivo === PASTA || arquivo.startsWith(PASTA + sep);
  // Rota do app, como /faturas, não é um arquivo: quem responde é o index.html.
  if (!dentro || !existsSync(arquivo) || statSync(arquivo).isDirectory()) {
    arquivo = join(PASTA, 'index.html');
  }
  const extensao = extname(arquivo);
  const cabecalhos = {
    'Content-Type': TIPOS[extensao] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  };
  if (COMPRIMIR.has(extensao)) {
    resposta.writeHead(200, { ...cabecalhos, 'Content-Encoding': 'gzip' });
    resposta.end(gzipSync(readFileSync(arquivo)));
  } else {
    resposta.writeHead(200, cabecalhos);
    createReadStream(arquivo).pipe(resposta);
  }
}).listen(PORTA, '127.0.0.1', () => {
  console.log(`Versão final em http://localhost:${PORTA} (Ctrl+C para parar)`);
});
