import { Component, computed, inject, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { faixasValidas } from '../../dominio/comprometimento';
import { ConfigStore } from '../../estado/config.store';
import { Icone } from '../../ui/icone/icone';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-alertas',
  imports: [Icone, RouterLink],
  template: `
    <div class="tela">
      <header class="topo">
        <a class="btn btn-icone" routerLink="/mais" aria-label="Voltar para Mais">
          <app-icone nome="chevron-left" />
        </a>
        <h1>Alertas e cobrança</h1>
        <span></span>
      </header>

      <section class="grupo">
        <h2>Renda comprometida</h2>
        <p class="rotulo">
          Quanto da renda do mês vai para a sua parte da fatura e os gastos fixos.
        </p>
        <div class="dupla">
          <div>
            <label class="form-label" for="alerta-atencao">Amarelo acima de (%)</label>
            <input
              #campoAtencao
              id="alerta-atencao"
              type="number"
              inputmode="numeric"
              min="1"
              max="99"
              class="form-control"
              [value]="atencao()"
              (input)="atencao.set(+campoAtencao.value)"
            />
          </div>
          <div>
            <label class="form-label" for="alerta-perigo">Vermelho acima de (%)</label>
            <input
              #campoPerigo
              id="alerta-perigo"
              type="number"
              inputmode="numeric"
              min="2"
              max="100"
              class="form-control"
              [value]="perigo()"
              (input)="perigo.set(+campoPerigo.value)"
            />
          </div>
        </div>
        @if (!valido()) {
          <p class="texto-erro" role="alert">
            Use números inteiros de 1 a 100, com o amarelo menor que o vermelho.
          </p>
        }
      </section>

      <section class="grupo">
        <h2><label for="alerta-pix">Minha chave Pix</label></h2>
        <p class="rotulo">
          Entra no fim das mensagens de cobrança. Ela também vai dentro do arquivo de backup.
        </p>
        <input
          #campoPix
          id="alerta-pix"
          class="form-control"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="E-mail, telefone, CPF ou chave aleatória"
          [value]="chavePix()"
          (input)="chavePix.set(campoPix.value)"
        />
      </section>

      <button type="button" class="btn btn-primary" [disabled]="!valido()" (click)="salvar()">
        Salvar
      </button>
    </div>
  `,
  styleUrl: './cadastro.scss',
})
export class Alertas {
  private readonly config = inject(ConfigStore);
  private readonly toasts = inject(ToastService);

  protected readonly atencao = linkedSignal(() => this.config.config().faixasAlerta.atencao);
  protected readonly perigo = linkedSignal(() => this.config.config().faixasAlerta.perigo);
  protected readonly chavePix = linkedSignal(() => this.config.config().chavePix ?? '');
  private readonly faixas = computed(() => ({ atencao: this.atencao(), perigo: this.perigo() }));
  protected readonly valido = computed(() => faixasValidas(this.faixas()));

  protected async salvar(): Promise<void> {
    await this.config.salvar({
      faixasAlerta: this.faixas(),
      chavePix: this.chavePix().trim() || undefined,
    });
    this.toasts.confirmar('Salvo');
  }
}
