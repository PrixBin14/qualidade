// Padrão de testes Prix&Bin — SEO técnico de todas as páginas do sitemap (só leitura).
// Uso: NODE_USE_ENV_PROXY=1 BASE=https://www.site.com.br node seo-paginas.js
// Desenvolvido por Prix&Bin Webdesign
const BASE = (process.env.BASE || '').replace(/\/$/, '');
if (!BASE) { console.error('informe BASE'); process.exit(1); }
const get = async (u, o = {}) => { try { return await fetch(u, { redirect: 'manual', ...o }); } catch (e) { return { status: 0, text: async () => '', headers: new Map() }; } };
(async () => {
  const sm = await (await get(BASE + '/sitemap.xml')).text();
  // usa os caminhos do sitemap sobre a BASE (permite testar o build local com o sitemap de produção)
  let urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => { const x = new URL(m[1].replace(/&amp;/g, '&')); return BASE + x.pathname + x.search; });
  // sem sitemap (site demonstrativo, prévia): aceita a lista em PAGINAS=/,/sobre/
  if (!urls.length && process.env.PAGINAS) { urls = process.env.PAGINAS.split(',').filter(Boolean).map(p => BASE + p); console.log('sem sitemap: usando a lista de PAGINAS'); }
  if (!urls.length) { console.error('sitemap vazio ou inacessível (status 0 = sem rede: use NODE_USE_ENV_PROXY=1 e libere o domínio). Para site sem sitemap, passe PAGINAS=/,/sobre/'); process.exit(1); }
  console.log('páginas no sitemap:', urls.length);
  const titulos = {}, descs = {}, links = new Set(); let falhas = 0;
  for (const u of urls) {
    const r = await get(u); const h = await r.text(); const m = re => (h.match(re) || [])[1];
    const t = m(/<title[^>]*>([^<]*)<\/title>/), d = m(/<meta name="description" content="([^"]*)"/);
    const can = m(/<link rel="canonical" href="([^"]*)"/), rob = m(/<meta name="robots" content="([^"]*)"/);
    const h1 = (h.match(/<h1[\s>]/g) || []).length, lang = m(/<html[^>]*lang="([^"]*)"/);
    const og = ['og:title', 'og:description', 'og:image', 'og:url'].filter(p => !h.includes(`property="${p}"`));
    let tipos = [], ldErro = 0;
    for (const s of [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(x => x[1])) {
      try { const j = JSON.parse(s); (j['@graph'] || [j]).forEach(o => tipos.push(o['@type'])); } catch { ldErro++; }
    }
    const semAlt = [...h.matchAll(/<img\b[^>]*>/g)].filter(x => !/\balt[=\s>]/.test(x[0])).length;
    const blank = [...h.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].filter(x => !/noopener|noreferrer/.test(x[0])).length;
    const hre = (h.match(/hreflang=/g) || []).length;
    [...h.matchAll(/href="([^"#]+)"/g)].forEach(x => links.add(x[1].replace(/&amp;/g, '&')));
    (titulos[t] = titulos[t] || []).push(u); (descs[d] = descs[d] || []).push(u);
    const p = [];
    if (r.status !== 200) p.push(r.status === 0 ? 'sem resposta (rede/proxy)' : 'status ' + r.status);
    if (!t) p.push('sem título'); else if (t.length > 65) p.push('título longo (' + t.length + ')');
    if (!d) p.push('sem descrição'); else if (d.length > 160 || d.length < 70) p.push('descrição ' + d.length + ' caracteres');
    if (!can) p.push('sem canonical'); else if (new URL(can).pathname.replace(/\/$/, '') !== new URL(u).pathname.replace(/\/$/, '')) p.push('canonical aponta para ' + can);
    // MODO=demo: num site demonstrativo o noindex é obrigatório, não erro
    if (rob && /noindex/.test(rob) && process.env.MODO !== 'demo') p.push('NOINDEX numa página do sitemap');
    if (h1 !== 1) p.push(h1 + ' h1');
    if (!lang) p.push('sem lang no <html>');
    if (og.length) p.push('falta ' + og.join(','));
    if (ldErro) p.push(ldErro + ' JSON-LD inválido');
    if (semAlt) p.push(semAlt + ' img sem alt');
    if (blank) p.push(blank + ' target=_blank sem noopener');
    if (p.length) falhas++;
    console.log((p.length ? '⚠ ' : '✓ ') + u.replace(BASE, '') + ' | ' + (t || '').length + '/' + (d || '').length + ' car. | LD: ' + tipos.join(',') + (hre ? ' | hreflang ' + hre : '') + (p.length ? ' | ' + p.join('; ') : ''));
  }
  for (const [t, l] of Object.entries(titulos)) if (l.length > 1) console.log('⚠ título repetido:', t, l.length, 'páginas');
  for (const [t, l] of Object.entries(descs)) if (l.length > 1) console.log('⚠ descrição repetida em', l.length, 'páginas');
  console.log('\nlinks internos com status diferente de 200:');
  for (const l of links) {
    if (!(l.startsWith('/') || l.startsWith(BASE))) continue;
    const r = await get(l.startsWith('/') ? BASE + l : l, { method: 'HEAD' });
    if (r.status !== 200) console.log('  ' + r.status + ' ' + l);
  }
  console.log('\nlinks externos (conferir no navegador, a nuvem pode não alcançar):');
  [...links].filter(l => /^https?:/.test(l) && !l.startsWith(BASE)).forEach(l => console.log('  ' + l.slice(0, 120)));
  if (falhas) { console.error('\n✗ ' + falhas + ' página(s) com problema de SEO.'); process.exit(1); }
  console.log('\n✓ SEO ok em todas as páginas.');
})();
