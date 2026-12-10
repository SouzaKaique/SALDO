import { effect, inject, Injectable } from '@angular/core';
import { lancarAssinaturas } from '../dados/assinaturas.repo';
import { RelogioService } from './relogio.service';

/** Ao abrir o app, e quando o dia vira com ele aberto, lança as assinaturas que faltam. */
@Injectable({ providedIn: 'root' })
export class AssinaturasService {
  constructor() {
    const relogio = inject(RelogioService);
    effect(() => {
      lancarAssinaturas(relogio.hoje()).catch((erro) =>
        console.error('Falha ao lançar as assinaturas', erro),
      );
    });
  }
}
