import { computed, effect, Injectable, signal } from '@angular/core';
import { db } from '../dados/banco';
import { consulta } from '../dados/consulta';
import { CONFIG_INICIAL } from '../dados/iniciais';
import { Config } from '../dominio/modelos';

@Injectable({ providedIn: 'root' })
export class ConfigStore {
  private readonly lida = consulta(
    () => null,
    () => db.config.get('config'),
  );
  /** Opções que ainda não existiam quando o banco foi criado usam o valor padrão. */
  readonly config = computed<Config>(() => ({ ...CONFIG_INICIAL, ...this.lida() }));

  private readonly midia = matchMedia('(prefers-color-scheme: light)');
  private readonly sistemaClaro = signal(this.midia.matches);

  constructor() {
    this.midia.addEventListener('change', (e) => this.sistemaClaro.set(e.matches));
    effect(() => {
      const config = this.lida();
      if (!config) return; // até o banco responder, vale o script do index.html
      // Cópia fora do banco, para o index.html ler antes do Angular carregar.
      localStorage.setItem('saldo-tema', config.tema);
      const claro = config.tema === 'claro' || (config.tema === 'sistema' && this.sistemaClaro());
      document.documentElement.setAttribute('data-bs-theme', claro ? 'light' : 'dark');
      document
        .querySelector('meta[name=theme-color]')
        ?.setAttribute('content', claro ? '#f7f5f2' : '#121117');
    });
  }

  async salvar(mudanca: Partial<Omit<Config, 'id'>>): Promise<void> {
    await db.config.put({ ...this.config(), ...mudanca });
  }
}
