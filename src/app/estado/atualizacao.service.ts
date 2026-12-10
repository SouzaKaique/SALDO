import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { ToastService } from '../ui/toast/toast.service';

const UMA_HORA = 3_600_000;

/**
 * O service worker guarda o app inteiro no aparelho e, por isso, continua
 * abrindo a versão antiga depois de uma publicação nova. Aqui avisamos quando
 * a nova já foi baixada. Quem ignorar recebe na próxima vez que abrir o app.
 */
@Injectable({ providedIn: 'root' })
export class AtualizacaoService {
  private readonly sw = inject(SwUpdate);
  private readonly toasts = inject(ToastService);
  private ultimaBusca = Date.now();

  constructor() {
    if (!this.sw.isEnabled) return; // desenvolvimento ou site sem HTTPS

    this.sw.versionUpdates
      .pipe(
        filter((evento) => evento.type === 'VERSION_READY'),
        takeUntilDestroyed(),
      )
      .subscribe(() =>
        this.toasts.mostrarAcao('Há uma versão nova do Saldo', {
          nome: 'Atualizar',
          executar: async () => location.reload(),
        }),
      );

    // Arquivos guardados corrompidos: só recarregar resolve.
    this.sw.unrecoverable.pipe(takeUntilDestroyed()).subscribe(() => location.reload());

    // Instalado no celular, o app pode ficar dias aberto sem recarregar.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - this.ultimaBusca < UMA_HORA) return;
      this.ultimaBusca = Date.now();
      this.sw.checkForUpdate().catch(() => undefined); // sem internet, tenta depois
    });
  }
}
