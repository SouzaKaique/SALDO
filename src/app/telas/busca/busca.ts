import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { buscar } from '../../dados/busca.repo';
import { consulta } from '../../dados/consulta';
import { contem, interpretarBusca } from '../../dominio/busca';
import { CadastrosStore } from '../../estado/cadastros.store';
import { EstadoVazio } from '../../ui/estado-vazio/estado-vazio';
import { Icone } from '../../ui/icone/icone';
import { ItemFaturaLinha } from '../../ui/item-fatura/item-fatura';

/** Espera a pessoa parar de digitar antes de procurar. */
const PAUSA = 200;

@Component({
  selector: 'app-busca',
  imports: [EstadoVazio, Icone, ItemFaturaLinha, RouterLink],
  template: `
    <div class="tela">
      <header class="topo">
        <a class="btn btn-icone" routerLink="/" aria-label="Voltar para o Início">
          <app-icone nome="chevron-left" />
        </a>
        <h1>Buscar</h1>
        <span></span>
      </header>

      <div>
        <label class="visually-hidden" for="busca-texto">Descrição, pessoa ou valor</label>
        <input
          #campo
          id="busca-texto"
          type="search"
          class="form-control"
          autocomplete="off"
          placeholder="Descrição, pessoa ou valor"
          autofocus
          [value]="texto()"
          (input)="texto.set(campo.value)"
        />
      </div>

      @if (resultado(); as r) {
        @if (r.itens.length) {
          <p class="rotulo" aria-live="polite">{{ resumo() }}</p>
          <ul class="limpa card lista-card">
            @for (item of r.itens; track item.lancamento.id) {
              <li><app-item-fatura [item]="item" [mostrarFatura]="true" /></li>
            }
          </ul>
        } @else {
          <app-estado-vazio
            titulo="Nada encontrado"
            texto="Procure por parte do nome, por uma pessoa ou por um valor, como 32,50."
          />
        }
      } @else {
        <p class="rotulo">
          Procura em todas as faturas. Um valor encontra o total da compra ou de uma parcela.
        </p>
      }
    </div>
  `,
  styles: `
    .lista-card {
      overflow: hidden;
    }
  `,
})
export class BuscaTela {
  private readonly cadastros = inject(CadastrosStore);

  protected readonly texto = signal('');
  private readonly parado = signal('');

  constructor() {
    effect((aoLimpar) => {
      const texto = this.texto();
      const espera = setTimeout(() => this.parado.set(texto), PAUSA);
      aoLimpar(() => clearTimeout(espera));
    });
  }

  private readonly pedido = computed(() => {
    const busca = interpretarBusca(this.parado());
    if (!busca) return null;
    const pessoas = this.cadastros
      .pessoas()
      .filter((pessoa) => contem(busca.termo, pessoa.nome, pessoa.apelido))
      .map((pessoa) => pessoa.id);
    return { busca, pessoas, refAtual: this.cadastros.refAtual() };
  });

  protected readonly resultado = consulta(this.pedido, async (pedido) =>
    pedido ? buscar(pedido.busca, pedido.pessoas, pedido.refAtual) : null,
  );
  protected readonly resumo = computed(() => {
    const resultado = this.resultado();
    if (!resultado) return '';
    const total = resultado.itens.length;
    if (resultado.temMais) return `Os ${total} mais recentes. Digite mais para refinar.`;
    return total === 1 ? '1 resultado' : `${total} resultados`;
  });
}
