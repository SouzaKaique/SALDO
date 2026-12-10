// Copia do Bootstrap Icons só os desenhos usados no app.
// Para acrescentar um ícone: inclua o nome na lista e rode `npm run icones`.
import { readFileSync, writeFileSync } from 'node:fs';

const NOMES = `
house-door house-door-fill receipt receipt-cutoff people people-fill three-dots plus-lg
chevron-left chevron-right chevron-down x-lg check-lg trash3 pencil credit-card wallet2
circle-half download upload person-plus cash-coin exclamation-triangle slash-circle
sliders bell clipboard whatsapp calendar2-range arrow-repeat search printer bar-chart check-circle arrow-return-left calendar3 pie-chart
cup-hot cart3 car-front play-btn bag house heart-pulse controller book airplane gift tag
`
  .trim()
  .split(/\s+/);

const linhas = NOMES.map((nome) => {
  const svg = readFileSync(`node_modules/bootstrap-icons/icons/${nome}.svg`, 'utf8');
  if (/<(circle|rect|g|polygon)\b/.test(svg)) throw new Error(`${nome} não usa só <path>`);
  const caminhos = [...svg.matchAll(/<path([^>]*)>/g)].map(([, atributos]) => {
    const d = /\sd="([^"]+)"/.exec(atributos)[1];
    return { d, vazado: /fill-rule="evenodd"/.test(atributos) };
  });
  return `  '${nome}': ${JSON.stringify(caminhos)},`;
});

writeFileSync(
  'src/app/ui/icone/icones.ts',
  `// Gerado por scripts/gerar-icones.mjs. Não edite à mão.
// Bootstrap Icons, licença MIT.
export const ICONES: Record<string, { d: string; vazado: boolean }[]> = {
${linhas.join('\n')}
};
`,
);
console.log(`${NOMES.length} ícones gerados.`);
