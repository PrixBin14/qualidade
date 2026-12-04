// Padrão de testes Prix&Bin — verificações que o axe e o SEO não cobrem (só leitura).
// Peso da página, terceiros, textos de rascunho esquecidos, alvo de toque (WCAG 2.5.8),
// movimento reduzido, piscadas (WCAG 2.3.1), imagens e fontes.
// Uso: BASE=https://www.site.com.br [PROXY=$HTTPS_PROXY] [PAGINAS=/,/sobre/] node extras-paginas.js
// Desenvolvido por Prix&Bin Webdesign
const { chromium } = require('playwright');
const BASE = (process.env.BASE || '').replace(/\/$/, '');
const ORIGEM = new URL(BASE).origin;
// orçamento de peso da 1ª visita, no celular
const TETO_CODIGO = 300 * 1024;   // HTML + CSS + JS
const TETO_TOTAL = 1500 * 1024;   // tudo
const RASCUNHO = /lorem ipsum|dolor sit amet|TODO:|FIXME|XXXXX|inserir aqui|insira aqui|texto de exemplo|seu texto aqui|\(00\) 00000|exemplo@exemplo|lorem\b/i;

(async () => {
  const b = await chromium.launch(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {});
  const paginas = (process.env.PAGINAS || '/').split(',').filter(Boolean);
  let falhas = 0;
  const terceirosGerais = new Set();

  for (const p of paginas) {
    const linhas = [];
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
    const page = await ctx.newPage();
    const req = [];
    page.on('response', async r => {
      const h = r.headers();
      let tam = +(h['content-length'] || 0);
      if (!tam) { try { tam = (await r.request().sizes()).responseBodySize || 0; } catch {} }
      req.push({ url: r.url(), tipo: (h['content-type'] || '').split(';')[0], tam, enc: h['content-encoding'] || '', cache: h['cache-control'] || '' });
    });
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    // 1. peso e terceiros
    let codigo = 0, total = 0;
    const terceiros = new Set();
    for (const r of req) {
      total += r.tam;
      if (/html|css|javascript/.test(r.tipo)) codigo += r.tam;
      const o = new URL(r.url).origin;
      if (o !== ORIGEM && !/^data:|^blob:/.test(r.url)) { terceiros.add(o); terceirosGerais.add(o); }
    }
    if (codigo > TETO_CODIGO) linhas.push(`código ${Math.round(codigo / 1024)} KB (teto ${TETO_CODIGO / 1024})`);
    if (total > TETO_TOTAL) linhas.push(`peso total ${Math.round(total / 1024)} KB (teto ${TETO_TOTAL / 1024})`);
    if (terceiros.size) linhas.push('terceiros: ' + [...terceiros].join(', '));
    const semGzip = req.filter(r => /html|css|javascript|svg/.test(r.tipo) && !r.enc && r.tam > 1500).length;
    if (semGzip) linhas.push(semGzip + ' arquivo(s) de texto sem compressão');

    // 2. textos de rascunho esquecidos
    const texto = await page.evaluate(() => document.body.innerText);
    const achou = texto.match(RASCUNHO);
    if (achou) linhas.push('texto de rascunho na página: "' + achou[0] + '"');

    // 3. alvo de toque no celular (WCAG 2.2 — 2.5.8: 24×24 px)
    const pequenos = await page.evaluate(() => {
      const fora = [];
      for (const el of document.querySelectorAll('a[href],button,input,select,textarea,summary,[role="button"]')) {
        // o alvo real de um campo dentro de um <label> é o rótulo inteiro
        const alvo = el.closest('label') || el;
        const r = alvo.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (getComputedStyle(el).display === 'contents') continue;
        if (el.closest('p, li:not([class]), figcaption')) continue; // link dentro de texto corrido é isento
        if (r.width < 24 || r.height < 24) fora.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30) + ` ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return fora;
    });
    if (pequenos.length) linhas.push('alvo de toque < 24px: ' + pequenos.slice(0, 5).join(', '));

    // 4. imagens: formato moderno, dimensões declaradas, lazy fora da 1ª tela
    const img = await page.evaluate(() => {
      const r = { semDim: [], antigo: [], semLazy: [] };
      for (const i of document.querySelectorAll('img')) {
        if (!i.currentSrc && !i.getAttribute('src')) continue; // placeholder preenchido por JS
        const n = (i.currentSrc || i.src).split('/').pop().slice(0, 32);
        if (!i.getAttribute('width') || !i.getAttribute('height')) r.semDim.push(n);
        if (/\.(jpe?g|png)(\?|$)/i.test(i.currentSrc || i.src)) r.antigo.push(n);
        if (i.getBoundingClientRect().top > innerHeight && i.loading !== 'lazy') r.semLazy.push(n);
      }
      return r;
    });
    if (img.semDim.length) linhas.push(img.semDim.length + ' img sem width/height (risco de CLS)');
    if (img.antigo.length) linhas.push(img.antigo.length + ' img em jpg/png (preferir webp/avif)');
    if (img.semLazy.length) linhas.push(img.semLazy.length + ' img fora da 1ª tela sem loading=lazy');

    // 5. piscadas rápidas (WCAG 2.3.1: no máximo 3 por segundo)
    const rapidas = await page.evaluate(() => {
      const f = [];
      for (const el of document.querySelectorAll('*')) {
        const s = getComputedStyle(el);
        if (s.animationName === 'none' || s.animationIterationCount !== 'infinite') continue;
        const dur = parseFloat(s.animationDuration) * (/ms$/.test(s.animationDuration) ? 1 : 1000);
        if (dur && dur < 1000) f.push(s.animationName + ' ' + s.animationDuration);
      }
      return f;
    });
    if (rapidas.length) linhas.push('animação infinita com ciclo < 1s (conferir 3 piscadas/s): ' + rapidas.join(', '));

    await ctx.close();

    // 6. movimento reduzido respeitado
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
    const p2 = await ctx2.newPage();
    await p2.goto(BASE + p, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(300);
    const animando = await p2.evaluate(() => [...document.querySelectorAll('*')]
      .filter(el => { const s = getComputedStyle(el); return s.animationName !== 'none' && s.animationIterationCount === 'infinite' && parseFloat(s.animationDuration) > 0.1 && !/glow|gentle|suave/i.test(s.animationName); })
      .map(el => getComputedStyle(el).animationName).slice(0, 5));
    if (animando.length) linhas.push('com "reduzir movimento" ainda anima: ' + [...new Set(animando)].join(', '));
    await ctx2.close();

    if (linhas.length) falhas++;
    console.log((linhas.length ? '⚠ ' : '✓ ') + p + ' | ' + Math.round(codigo / 1024) + ' KB de código, ' + Math.round(total / 1024) + ' KB no total'
      + (linhas.length ? '\n    - ' + linhas.join('\n    - ') : ''));
  }

  // 7. fontes e favicon (na home)
  const ctx = await b.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const extra = await page.evaluate(() => ({
    favicon: !!document.querySelector('link[rel~="icon"]'),
    manifest: !!document.querySelector('link[rel="manifest"]'),
    temaCor: !!document.querySelector('meta[name="theme-color"]'),
    fontes: [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } })
      .filter(r => r.constructor.name === 'CSSFontFaceRule')
      .map(r => (r.style.getPropertyValue('font-family') || '?') + ' display:' + (r.style.getPropertyValue('font-display') || 'auto')),
  }));
  console.log('\nfavicon: ' + (extra.favicon ? '✓' : '⚠ ausente')
    + ' | manifest: ' + (extra.manifest ? '✓' : 'ausente (opcional)')
    + ' | theme-color: ' + (extra.temaCor ? '✓' : 'ausente (opcional)'));
  extra.fontes.forEach(f => console.log('fonte: ' + f + (/display:(auto|)$/.test(f) ? '  ⚠ sem font-display: swap' : '')));
  console.log('terceiros em todas as páginas: ' + (terceirosGerais.size ? [...terceirosGerais].join(', ') : 'nenhum (ótimo para a LGPD)'));
  console.log('\npáginas com alguma observação: ' + falhas + ' de ' + paginas.length);
  await ctx.close(); await b.close();
  if (falhas) process.exit(1);
})();
