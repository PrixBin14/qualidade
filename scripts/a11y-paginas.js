// Padrão de testes Prix&Bin — acessibilidade em TODAS as páginas (axe-core + teclado + responsividade).
// Uso: BASE=https://www.site.com.br [PROXY=$HTTPS_PROXY] [LANGS=pt,en,es LANG_COOKIE=pb-lang] [EXTRA=/legal,/login] node a11y-paginas.js
// Requer axe-core instalado na pasta atual (npm i axe-core). Desenvolvido por Prix&Bin Webdesign
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.cwd()] }), 'utf8');
const BASE = (process.env.BASE || '').replace(/\/$/, '');
const LANGS = (process.env.LANGS || '').split(',').filter(Boolean);
const LARGURAS = [320, 375, 390, 768, 1024, 1440];
(async () => {
  const browser = await chromium.launch(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {});
  const ctx0 = await browser.newContext(); const p0 = await ctx0.newPage();
  await p0.goto(BASE + '/sitemap.xml');
  const sm = await p0.content(); await ctx0.close();
  const paginas = [...new Set([...[...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1].replace(/&amp;/g, '&')).pathname),
    ...(process.env.EXTRA || '').split(',').filter(Boolean), '/pagina-inexistente-teste'])];
  console.log('páginas:', paginas.length, '| idiomas:', LANGS.length ? LANGS.join(',') : 'padrão');
  const resumo = {}; let falhas = 0;
  for (const lang of (LANGS.length ? LANGS : [''])) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (lang) await ctx.addCookies([{ name: process.env.LANG_COOKIE || 'lang', value: lang, url: BASE }]);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message.slice(0, 140)));
    page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 140)); });
    for (const p of paginas) {
      errs.length = 0;
      await page.goto(BASE + p, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
      // renderiza o que está fora da tela: com content-visibility: auto o axe lê cores padrão e inventa erro de contraste
      await page.evaluate(async () => {
        document.querySelectorAll('*').forEach(e => { if (getComputedStyle(e).contentVisibility === 'auto') e.style.contentVisibility = 'visible'; });
        document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; });
        for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(400);
      await page.evaluate(AXE);
      const v = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }))
        .violations.map(v => `${v.id} [${v.impact}] ×${v.nodes.length}: ${v.nodes[0].target.join(' ')}`));
      v.forEach(x => { (resumo[x.split(':')[0]] = resumo[x.split(':')[0]] || []).push((lang || '') + p); });
      const linha = [];
      if (v.length) linha.push('axe: ' + v.join(' | '));
      if (errs.length) linha.push('console: ' + [...new Set(errs)].join(' | '));
      if (lang === LANGS[0] || !lang) {
        await page.goto(BASE + p, { waitUntil: 'networkidle' });
        const vistos = new Set(); const semFoco = []; let primeiro = null;
        for (let i = 0; i < 150; i++) {
          await page.keyboard.press('Tab');
          const f = await page.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return null;
            const s = getComputedStyle(el), r = el.getBoundingClientRect();
            return { k: el.tagName + (el.textContent || '').trim().slice(0, 30) + Math.round(r.top + scrollY), nome: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
              visivel: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none', zero: !r.width || !r.height }; });
          if (!f) continue; if (!primeiro) primeiro = f.nome; if (vistos.has(f.k)) break; vistos.add(f.k);
          if (!f.visivel && !f.zero) semFoco.push(f.nome);
        }
        if (!/pular|skip|saltar/i.test(primeiro || '')) linha.push('1º Tab não é "pular para o conteúdo" (' + primeiro + ')');
        if (semFoco.length) linha.push('foco invisível em ' + semFoco.length + ': ' + semFoco.slice(0, 4).join(', '));
        for (const w of LARGURAS) {
          await page.setViewportSize({ width: w, height: 800 }); await page.goto(BASE + p, { waitUntil: 'networkidle' });
          const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (o > 0) linha.push(`rolagem horizontal em ${w}px (+${o}px)`);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      if (linha.length) falhas++;
      console.log((linha.length ? '⚠ ' : '✓ ') + (lang ? lang + ' ' : '') + p + (linha.length ? ' — ' + linha.join(' ; ') : ''));
    }
    await ctx.close();
  }
  await browser.close();
  console.log('\nRESUMO axe:', Object.keys(resumo).length ? JSON.stringify(Object.fromEntries(Object.entries(resumo).map(([k, v]) => [k, v.length + ' páginas']))) : 'nenhuma violação');
  console.log('Lembrete: contraste sobre degradê/imagem o axe não mede. Conferir com WAVE e à mão (texto grande ≥ 3:1, normal ≥ 4,5:1).');
  if (falhas) { console.error('\n✗ ' + falhas + ' página(s) com problema.'); process.exit(1); }
  console.log('\n✓ todas as páginas passaram.');
})();
