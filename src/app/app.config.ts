import {
  ApplicationConfig,
  inject,
  Injectable,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  provideRouter,
  RouterStateSnapshot,
  TitleStrategy,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';

@Injectable()
class TituloSaldo extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(rota: RouterStateSnapshot): void {
    const titulo = this.buildTitle(rota);
    this.title.setTitle(titulo ? `${titulo} · saldo` : 'saldo');
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      // Animação nativa do navegador entre telas; sem suporte, troca direto.
      withViewTransitions({ skipInitialTransition: true }),
    ),
    { provide: TitleStrategy, useClass: TituloSaldo },
    // Guarda o app no aparelho para abrir sem internet. Desligado no `npm start`,
    // senão o navegador mostraria uma versão antiga enquanto você programa.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:5000',
    }),
  ],
};
