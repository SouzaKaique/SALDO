import { decodificarOfx, ExtratoOfx, lerOfx } from '../dominio/ofx-parser';

/*
 * Web Worker: este código roda numa linha de execução separada da tela. Assim
 * a interface continua respondendo mesmo com um arquivo grande. Os dois lados só
 * conversam por mensagens.
 */

export type RespostaOfx = { extrato: ExtratoOfx } | { erro: string };

addEventListener('message', ({ data }: MessageEvent<ArrayBuffer>) => {
  let resposta: RespostaOfx;
  try {
    resposta = { extrato: lerOfx(decodificarOfx(new Uint8Array(data))) };
  } catch (erro) {
    resposta = { erro: erro instanceof Error ? erro.message : 'Não foi possível ler o arquivo.' };
  }
  postMessage(resposta);
});
