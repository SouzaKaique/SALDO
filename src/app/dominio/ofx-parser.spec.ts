import { decodificarOfx, lerData, lerOfx, valorParaCentavos } from './ofx-parser';

const CABECALHO = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
`;

/** Mesma estrutura do arquivo do Nubank, com dados inventados. */
function nubank(transacoes: string): string {
  return `${CABECALHO}<OFX>
<CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS>
<CURDEF>BRL</CURDEF>
<BANKTRANLIST>
<DTSTART>20261201000000[-3:BRT]</DTSTART>
<DTEND>20270101000000[-3:BRT]</DTEND>
${transacoes}
</BANKTRANLIST>
<LEDGERBAL>
<BALAMT>-1372.76</BALAMT>
<DTASOF>20270101000000[-3:BRT]</DTASOF>
</LEDGERBAL>
</CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;
}

const COMPRA = `<STMTTRN>
<TRNTYPE>DEBIT</TRNTYPE>
<DTPOSTED>20261210000000[-3:BRT]</DTPOSTED>
<TRNAMT>-32.50</TRNAMT>
<FITID>abc-1</FITID>
<MEMO>Padaria São João</MEMO>
</STMTTRN>`;

describe('lerOfx', () => {
  it('lê o formato do Nubank', () => {
    const extrato = lerOfx(nubank(COMPRA));
    expect(extrato).toEqual({
      inicio: '2026-12-01',
      fim: '2027-01-01',
      saldoCentavos: -137276,
      lancamentos: [
        { fitId: 'abc-1', data: '2026-12-10', valorCentavos: -3250, memo: 'Padaria São João' },
      ],
    });
  });

  it('caso 13: SGML sem fechamento e acentos em Windows-1252', () => {
    const texto = nubank(`<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261212
<TRNAMT>-32.50
<FITID>1
<MEMO>Pão de Açúcar
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261213
<TRNAMT>10
<FITID>2
<MEMO>Crédito
</STMTTRN>`);
    const bytes = Uint8Array.from(texto, (letra) => letra.charCodeAt(0));
    const { lancamentos } = lerOfx(decodificarOfx(bytes));
    expect(lancamentos.map((l) => [l.memo, l.valorCentavos, l.data])).toEqual([
      ['Pão de Açúcar', -3250, '2026-12-12'],
      ['Crédito', 1000, '2026-12-13'],
    ]);
  });

  it('UTF-8 de verdade, mesmo com o cabeçalho dizendo 1252', () => {
    const bytes = new TextEncoder().encode(nubank(COMPRA));
    expect(lerOfx(decodificarOfx(bytes)).lancamentos[0].memo).toBe('Padaria São João');
  });

  it('lê OFX 2.x em XML, com entidades e CDATA', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><?OFX OFXHEADER="200"?>
<OFX><CREDITCARDMSGSRSV1><BANKTRANLIST>
<STMTTRN><DTPOSTED>20261210</DTPOSTED><TRNAMT>-1.00</TRNAMT><FITID>1</FITID><MEMO>A &amp; B &#233;</MEMO></STMTTRN>
<STMTTRN><DTPOSTED>20261210</DTPOSTED><TRNAMT>-2.00</TRNAMT><FITID>2</FITID><MEMO><![CDATA[C & D <x>]]></MEMO></STMTTRN>
</BANKTRANLIST></CREDITCARDMSGSRSV1></OFX>`;
    expect(lerOfx(xml).lancamentos.map((l) => l.memo)).toEqual(['A & B é', 'C & D <x>']);
  });

  it('explica quando o arquivo não serve', () => {
    expect(() => lerOfx('oi')).toThrow('não é um OFX');
    expect(() => lerOfx('<OFX><BANKMSGSRSV1></BANKMSGSRSV1></OFX>')).toThrow('cartão');
    expect(() => lerOfx(nubank(''))).toThrow('nenhum lançamento');
    expect(() => lerOfx(nubank('<STMTTRN><FITID>1</FITID></STMTTRN>'))).toThrow('incompleto');
  });
});

describe('valorParaCentavos', () => {
  it('caso 11: sem erro de arredondamento', () => {
    expect(valorParaCentavos('-1372.76')).toBe(-137276);
    expect(valorParaCentavos('4.35')).toBe(435);
    expect(valorParaCentavos('+10')).toBe(1000);
    expect(valorParaCentavos('0.5')).toBe(50);
    expect(valorParaCentavos('-7.1000')).toBe(-710);
    expect(() => valorParaCentavos('1.234')).toThrow('1.234');
    expect(() => valorParaCentavos('abc')).toThrow('abc');
  });
});

describe('lerData', () => {
  it('usa só a data, no fuso de Brasília', () => {
    expect(lerData('20261210000000[-3:BRT]')).toBe('2026-12-10');
    expect(lerData('20261210')).toBe('2026-12-10');
    expect(lerData('20270101020000[0:GMT]')).toBe('2026-12-31');
    expect(lerData('20270101020000.000[0:GMT]')).toBe('2026-12-31');
  });
});
