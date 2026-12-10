import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FolhasService } from '../estado/folhas.service';
import { Icone } from '../ui/icone/icone';
import { Logo } from '../ui/logo/logo';

@Component({
  selector: 'app-navegacao',
  imports: [RouterLink, RouterLinkActive, Icone, Logo],
  template: `
    <nav class="navegacao" aria-label="Principal">
      <a class="marca" routerLink="/" aria-label="saldo, ir para o Início">
        <app-logo [tamanho]="36" [comNome]="true" />
      </a>
      @for (aba of abas; track aba.rota) {
        <a
          class="aba"
          [routerLink]="aba.rota"
          routerLinkActive="ativa"
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="{ exact: aba.rota === '/' }"
        >
          <app-icone [nome]="aba.icone" [tamanho]="22" />
          <span>{{ aba.nome }}</span>
        </a>
      }
      <a
        class="aba busca"
        routerLink="/busca"
        routerLinkActive="ativa"
        ariaCurrentWhenActive="page"
      >
        <app-icone nome="search" [tamanho]="22" />
        <span>Buscar</span>
      </a>
      <button type="button" class="nova" (click)="folhas.novaCompra()">
        <app-icone nome="plus-lg" [tamanho]="22" />
        <span>Nova compra</span>
      </button>
    </nav>
  `,
  styleUrl: './navegacao.scss',
})
export class Navegacao {
  protected readonly folhas = inject(FolhasService);
  protected readonly abas = [
    { rota: '/', nome: 'Início', icone: 'house-door' },
    { rota: '/faturas', nome: 'Faturas', icone: 'receipt' },
    { rota: '/pessoas', nome: 'Pessoas', icone: 'people' },
    { rota: '/mais', nome: 'Mais', icone: 'three-dots' },
  ];
}
