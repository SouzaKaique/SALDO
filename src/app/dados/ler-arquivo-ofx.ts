import { ExtratoOfx } from '../dominio/ofx-parser';
import type { RespostaOfx } from './ofx.worker';

/** Manda o arquivo para o worker e espera a resposta. */
export async function lerArquivoOfx(arquivo: File): Promise<ExtratoOfx> {
  const bytes = await arquivo.arrayBuffer();
  const worker = new Worker(new URL('./ofx.worker', import.meta.url), { type: 'module' });
  try {
    return await new Promise<ExtratoOfx>((pronto, falhou) => {
      worker.onmessage = ({ data }: MessageEvent<RespostaOfx>) =>
        'extrato' in data ? pronto(data.extrato) : falhou(new Error(data.erro));
      worker.onerror = () => falhou(new Error('Não foi possível ler o arquivo.'));
      worker.postMessage(bytes, [bytes]); // transfere a memória em vez de copiar
    });
  } finally {
    worker.terminate();
  }
}
