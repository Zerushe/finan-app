// Rodar com: node testes/leitor-bancos.test.js
const assert = require('assert');
const { lerTextoDoBanco: ler, ehDuplicado, sugerirCategoria } = require('../leitor-bancos.js');
const agora = new Date(2026, 11, 5, 12, 0);
const casos = [
  ['Seu Pix foi enviado\nSeu Pix de R$ 10 foi enviado\nSexta-feira, 04 de dezembro de 2026, às 06:19:35.\nPara\nFulano de Tal',
    { tipo: 'despesa', meio: 'pix', valor: 10, data: '2026-12-04', hora: '06:19', banco: 'Mercado Pago' }],
  ['Seu PIX foi enviado!\nPIX enviado em 05/12/2026 as 07:36 no valor de R$ 0,10.',
    { tipo: 'despesa', meio: 'pix', valor: 0.10, data: '2026-12-05', hora: '07:36', banco: 'Santander' }],
  ['Você acaba de receber um PIX!\nPIX recebido em 05/12/2026 as 07:38 no valor de R$ 0,01.',
    { tipo: 'receita', meio: 'pix', valor: 0.01, data: '2026-12-05', hora: '07:38' }],
  ['Compra aprovada!\nCompra no cartão final 3282, de R$ 19,99, em 05/12/26, às 12:40, em SHN PIRASSUNUNG, aprovada.',
    { tipo: 'despesa', meio: 'credito', valor: 19.99, data: '2026-12-05', hora: '12:40', cartao_final: '3282', descricao: 'Shn Pirassunung' }],
  ['Compra aprovada!\nCompra no cartão final 3282, de R$ 1.234,50, em 05/12/26, às 12:40, em LOJA X, aprovada.',
    { valor: 1234.5 }],
  ['Cartão Santander\nShn Pirassununga. Pirassununga, SP\nR$ 19,99',
    { tipo: 'despesa', meio: 'credito', valor: 19.99, data: '2026-12-05', origem: 'carteira', descricao: 'Shn Pirassununga' }],
  ['O sorteio do IPHONE 18 está ativo! Resgate seu número da sorte agora.', null],
];
let ok = 0;
for (const [txt, esperado] of casos) {
  const r = ler(txt, agora);
  if (esperado === null) assert.strictEqual(r, null, txt);
  else for (const k of Object.keys(esperado)) assert.deepStrictEqual(r && r[k], esperado[k], `${k} em: ${txt}`);
  ok++;
}
// Notificação do banco + da Carteira para a mesma compra = um lançamento só.
const compra = ler(casos[3][0], agora);
const carteira = { ...ler(casos[5][0], agora), hora: '12:41' };
assert.ok(ehDuplicado(carteira, [compra]));
assert.ok(!ehDuplicado({ ...carteira, valor: 20 }, [compra]));
assert.strictEqual(sugerirCategoria('Shn Pirassunung', [{ descricao: 'Shn Pirassununga', categoria: 'alimentacao' }]), 'alimentacao');
console.log(`ok: ${ok + 3} verificações`);
