// G6 · Capturas da home em 390 e 1280 px, para o item G8 (olhar a tela).
// Lê BASE (endereço do site) e SAIDA (pasta onde grava) do ambiente.
// Desenvolvido por Prix&Bin Webdesign
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://127.0.0.1:8080";
const SAIDA = process.env.SAIDA || "qualidade-relatorio";

const TELAS = [
  ["celular", 390],
  ["computador", 1280],
];

(async () => {
  const navegador = await chromium.launch();
  try {
    for (const [nome, largura] of TELAS) {
      const pagina = await navegador.newPage({
        viewport: { width: largura, height: 900 },
      });
      await pagina.goto(BASE + "/", { waitUntil: "networkidle" });
      await pagina.waitForTimeout(600);
      await pagina.screenshot({
        path: `${SAIDA}/home-${nome}.png`,
        fullPage: true,
      });
      await pagina.close();
      console.log(`✓ home-${nome}.png (${largura} px)`);
    }
  } finally {
    await navegador.close();
  }
})().catch((erro) => {
  console.error("falhou ao capturar:", erro.message);
  process.exit(1);
});
