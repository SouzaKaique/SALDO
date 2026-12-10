import { Injectable, signal } from '@angular/core';
import { hojeISO } from '../dominio/datas';

/** Data de hoje como signal; atualiza quando o app volta para a frente. */
@Injectable({ providedIn: 'root' })
export class RelogioService {
  private readonly data = signal(hojeISO());
  readonly hoje = this.data.asReadonly();

  constructor() {
    document.addEventListener('visibilitychange', () => this.data.set(hojeISO()));
  }
}
