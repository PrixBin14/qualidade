// Servidor estático mínimo, só para os testes rodarem contra o build.
// Uso: node qualidade/servidor.js dist 8080
// Sem dependências: usa só o que vem no Node. Desenvolvido por Prix&Bin Webdesign
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const raiz = path.resolve(process.argv[2] || 'dist');
const porta = +(process.argv[3] || 8080);
const tipos = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
};
http.createServer((req, res) => {
  const pedido = decodeURIComponent(req.url.split('?')[0]);
  let arquivo = path.join(raiz, pedido);
  if (pedido.endsWith('/')) arquivo = path.join(arquivo, 'index.html');
  // impede sair da pasta do build
  if (!arquivo.startsWith(raiz)) { res.writeHead(403); return res.end('proibido'); }
  fs.readFile(arquivo, (erro, dados) => {
    if (erro) {
      // imita o ErrorDocument do .htaccess: página 404 de verdade
      return fs.readFile(path.join(raiz, '404.html'), (e2, d404) => {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(e2 ? 'nao encontrado' : d404);
      });
    }
    const tipo = tipos[path.extname(arquivo)] || 'application/octet-stream';
    const cab = { 'Content-Type': tipo };
    if (/text|javascript|svg|xml/.test(tipo)) {
      cab['Content-Encoding'] = 'gzip';
      res.writeHead(200, cab);
      res.end(zlib.gzipSync(dados));
    } else {
      res.writeHead(200, cab);
      res.end(dados);
    }
  });
}).listen(porta, '127.0.0.1', () => console.log('servindo ' + raiz + ' em http://127.0.0.1:' + porta));
