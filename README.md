# saldo

Saiba o que é seu na fatura e quanto sobra no mês.

App pessoal em Angular. Os dados ficam só no navegador (IndexedDB); não há servidor nem login.

## Rodar

Precisa do Node 24.15 ou mais novo (com nvm: `nvm install 24` e `nvm use 24`). Todos os comandos são no terminal, dentro da pasta do projeto.

| Comando | O que faz | Resultado esperado |
|---|---|---|
| `npm install` | instala as dependências | `found 0 vulnerabilities` |
| `npm start` | abre para desenvolver | `Local: http://localhost:4200/` |
| `npm test` | roda os testes | todos os arquivos `passed` |
| `npm run build` | gera a versão final em `dist/saldo/browser` | `bundle generation complete`; falha se o pacote inicial passar do limite |
| `npm run previa` | gera e abre a versão final, com modo offline | `Versão final em http://localhost:4300` |
| `npm run celular` | igual ao `start`, mas visível na rede local | `Network: http://192.168.x.x:4200/` |
| `npm run icones` | refaz `icones.ts` após mudar a lista em `scripts/gerar-icones.mjs` | `49 ícones gerados.` |

## Testar no celular

1. Deixe o PC e o celular no mesmo Wi-Fi.
2. Rode `npm run celular`. Se o Firewall do Windows perguntar, permita em redes privadas.
3. No celular, abra o endereço que aparece em `Network`.

Pelo IP não há HTTPS, então instalar o app e usar sem internet só funcionam depois de publicar.

## Publicar (Cloudflare Pages)

Só os arquivos do app vão para a internet. Seus dados continuam no aparelho.

1. Rode `npm run build`. A pasta pronta é `dist/saldo/browser`.
2. Crie uma conta gratuita em cloudflare.com e abra **Workers & Pages**.
3. **Create application** > **Get started** > **Drag and drop your files**.
4. Dê um nome ao projeto (ele vira o endereço, `nome.pages.dev`) e arraste a pasta `browser`.
5. **Deploy site** e, ao terminar o envio, **Save and Deploy**.

Para atualizar: `npm run build`, abra o projeto, **Create a new deployment**, escolha produção e
arraste a pasta de novo. O app avisa "Há uma versão nova do Saldo" quando terminar de baixá-la.

**Escolha bem o nome e não mude depois:** os dados pertencem ao endereço. Para levar dados de um
endereço ou aparelho para outro, use Mais > Salvar backup e Restaurar backup.

### Instalar no celular

- **Android (Chrome):** abra o endereço, menu ⋮ > Adicionar à tela inicial > Instalar.
- **iPhone (Safari):** abra o endereço, botão Compartilhar > Adicionar à Tela de Início.

Abra uma vez com internet e espere uns 10 segundos: é o tempo de o app se guardar no aparelho.

## Conferir o Lighthouse

1. Rode `npm run previa`.
2. Abra `http://localhost:4300` no Chrome em janela anônima.
3. F12 > Lighthouse > Mobile > Analyze page load.

## Importar a fatura (OFX)

Mais > Importar OFX. O arquivo é lido no próprio aparelho. Pode importar a mesma fatura quantas
vezes quiser: só entram as novidades. Arquivos `.ofx` e backups estão no `.gitignore`, porque têm
dados pessoais e não devem ir para o GitHub.

O que aprendemos com um arquivo real do Nubank (`dominio/ofx-parser.ts` e `conciliacao.ts`):

- O `FITID` **não é único**: uma compra e o IOF ou o estorno dela dividem o mesmo código. O app
  identifica cada item por `FITID` + descrição e usa a repetição para ligar um ao outro.
- O cabeçalho diz Windows-1252, mas o texto vem em UTF-8. O leitor testa UTF-8 primeiro.
- Da parcela 2 em diante, a data é a do início da fatura. A data real parece estar no começo do
  `FITID`; como isso não é documentado, só é usada se fizer sentido.
- Créditos que chegam antes do pagamento aparecem no arquivo, mas não no total do banco. Se a
  diferença for exatamente a soma deles, o app sugere a fatura anterior.

## Organização

| Pasta | Papel |
|---|---|
| `src/app/dominio` | regras de negócio em funções puras, sem Angular nem banco, com testes |
| `src/app/dados` | leitura e escrita no Dexie |
| `src/app/estado` | services com signals: juntam banco + regras para as telas |
| `src/app/ui` | componentes reutilizáveis |
| `src/app/layout` e `src/app/telas` | navegação e telas |
| `src/styles` | tokens visuais, Bootstrap reduzido e animações |

O caminho de um dado: a tela chama uma função de `dados` → o Dexie grava → `consulta()` percebe a
mudança e atualiza um signal → os `computed()` da `estado` recalculam → a tela redesenha sozinha.

## Regras decididas

- Valores sempre em centavos inteiros; datas como texto `AAAA-MM-DD`.
- O Início mostra o mês da **próxima fatura a vencer**; no dia do vencimento ainda é ela.
- **Recebimentos não somam no saldo do mês.** O saldo já desconta só a minha parte; somar contaria
  o dinheiro duas vezes. Ao lado aparece quanto sobraria se ninguém pagasse.
- O centavo que sobra numa divisão é meu; se eu não participo, é da primeira pessoa.
- Em compra parcelada, fecham tanto cada parcela quanto o total de cada pessoa.
- Estorno vinculado segue sempre a proporção atual da compra.
- Mudar os dias do cartão não altera a fatura aberta nem as passadas.
- Limite usado = tudo que ainda vai ser cobrado, a partir da fatura atual, exceto faturas pagas.

- Renda comprometida = (minha parte + gastos fixos) ÷ renda do mês. O limite exato de cada faixa
  ainda pertence à cor de baixo: 50,0% é verde.
- O limite por categoria conta só a minha parte no cartão; gastos fixos ficam de fora.
- O saldo previsto usa só o que já está lançado, sem estimar compras novas.
- Deslizar no resumo da fatura troca de mês; deslizar numa compra anula ou divide.
- O que veio do OFX fica na fatura que o banco informou, mesmo se a data for editada.
- Importar cria só as parcelas que faltam (3/4 cria a 3 e a 4). As próximas ficam como "prevista"
  até o banco confirmar.
- Sem regra, a importação repete a última categoria daquela descrição, mas nunca a divisão.
- Entre várias regras que servem, vale a de texto mais longo.
- Só a última importação pode ser desfeita.
- Assinatura entra sozinha quando a fatura abre, ao abrir o app. Se ele ficar meses fechado, lança
  todas as que faltaram. Excluir um mês não faz ele voltar.
- O OFX confirma a assinatura pelo nome no banco, aceitando até 25% de variação no preço, e o preço
  novo passa a valer para os próximos meses.
- Anular ou dividir uma assinatura pergunta se vale só no mês ou daqui para a frente.
- O relatório só compara com o mês anterior se houver compras nele.

## Cuidados de desempenho

- `animate.enter` e `animate.leave` só em poucos itens. O Angular mede cada item animado: com 500, a
  tela levava segundos para abrir. Por isso só os 10 primeiros entram animados.
- Listas longas desenham 30 itens e acrescentam mais ao rolar (`carregar-mais.ts`).
- A busca percorre o banco com o `filter` do Dexie e guarda só os resultados (no máximo 50).
- Gestos usam `addEventListener` direto, para o Angular não redesenhar a cada pixel.

## Fases

- [x] **1.** Visual, cartões, compras e parcelas, faturas, divisão, pessoas, recebimentos, renda e
  gastos fixos, Início, backup.
- [x] **2.** % comprometido e faixas de alerta, limite por categoria, próximos meses com saldo
  previsto, mensagem de cobrança e chave Pix, gestos de deslizar, uso offline (service worker),
  passada de animações e desempenho.
- [x] **3A.** Importação de OFX com pré-visualização, conciliação e desfazer; regras automáticas.
- [x] **3B.** Assinaturas recorrentes, relatório mensal (com impressão), busca por descrição, pessoa
  ou valor.
