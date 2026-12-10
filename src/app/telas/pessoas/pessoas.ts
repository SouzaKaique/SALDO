import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatarBRL } from '../../dominio/dinheiro';
import { CadastrosStore } from '../../estado/cadastros.store';
import { PessoasStore } from '../../estado/pessoas.store';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { EstadoVazio } from '../../ui/estado-vazio/estado-vazio';
import { Icone } from '../../ui/icone/icone';
import { ValorAnimado } from '../../ui/valor-animado/valor-animado';
import { PessoaSheet } from './pessoa-sheet';

@Component({
  selector: 'app-pessoas',
  imports: [ChipPessoa, EstadoVazio, Icone, PessoaSheet, RouterLink, ValorAnimado],
  template: `
    <div class="tela">
      <header class="topo">
        <h1>Pessoas</h1>
        <button type="button" class="btn btn-suave" (click)="criando.set(true)">
          <app-icone nome="person-plus" /> Nova
        </button>
      </header>

      @if (store.carregado()) {
        @if (store.resumos().length) {
          <section>
            <p class="rotulo">Total a receber</p>
            <app-valor-animado
              class="valor-principal texto-ok"
              [centavos]="store.totalPendente()"
            />
          </section>
          <ul class="limpa card lista-card">
            @for (r of store.resumos(); track r.pessoa.id; let i = $index) {
              <li animate.enter="entra" [style.--i]="i">
                <a class="linha" [routerLink]="['/pessoas', r.pessoa.id]">
                  <app-chip-pessoa
                    class="linha-texto"
                    [nome]="cadastros.nomeDe(r.pessoa.id)"
                    [cor]="r.pessoa.cor"
                    [tamanho]="36"
                  />
                  <span class="saldo">
                    <span class="valor" [class.rotulo]="!r.pendente">
                      {{ r.pendente ? formatarBRL(r.pendente) : 'Em dia' }}
                    </span>
                    @if (r.futuro) {
                      <span class="rotulo valor">+ {{ formatarBRL(r.futuro) }} a vencer</span>
                    }
                  </span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <app-estado-vazio
            titulo="Ninguém por aqui ainda"
            texto="Cadastre quem usa ou divide o seu cartão para saber quanto cada um deve."
          >
            <button type="button" class="btn btn-primary" (click)="criando.set(true)">
              Adicionar pessoa
            </button>
          </app-estado-vazio>
        }
      }
    </div>
    @if (criando()) {
      <app-pessoa-sheet (fechado)="criando.set(false)" />
    }
  `,
  styles: `
    .saldo {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-weight: 600;
    }
    .saldo .rotulo {
      font-weight: 400;
    }
  `,
})
export class Pessoas {
  protected readonly store = inject(PessoasStore);
  protected readonly cadastros = inject(CadastrosStore);
  protected readonly criando = signal(false);
  protected readonly formatarBRL = formatarBRL;
}
