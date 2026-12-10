import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { divisoesEntre } from '../../dados/compras.repo';
import { consulta } from '../../dados/consulta';
import { divisoesFuturas } from '../../dominio/assinaturas';
import { formatarRef, somarMeses } from '../../dominio/datas';
import { formatarBRL, somar } from '../../dominio/dinheiro';
import { EU, Ref } from '../../dominio/modelos';
import { MESES_MAXIMO, preverMeses } from '../../dominio/previsao';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FaturaStore } from '../../estado/fatura.store';
import { BarraDivisao, Segmento } from '../../ui/barra-divisao/barra-divisao';
import { Icone } from '../../ui/icone/icone';
import { ValorAnimado } from '../../ui/valor-animado/valor-animado';

const COR_MINHA = 'var(--saldo-accent)';
const COR_TERCEIROS = 'var(--saldo-muted)';

@Component({
  selector: 'app-parcelas-futuras',
  imports: [BarraDivisao, Icone, RouterLink, ValorAnimado],
  templateUrl: './parcelas-futuras.html',
  styleUrl: './parcelas-futuras.scss',
})
export class ParcelasFuturas {
  private readonly cadastros = inject(CadastrosStore);
  private readonly faturaStore = inject(FaturaStore);
  private readonly router = inject(Router);

  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarRef = formatarRef;
  protected readonly COR_MINHA = COR_MINHA;
  protected readonly COR_TERCEIROS = COR_TERCEIROS;

  /** O mês atual já está no Início; aqui começa no seguinte. */
  private readonly inicio = computed(() => somarMeses(this.cadastros.refAtual(), 1));
  private readonly divisoes = consulta(this.inicio, (inicio) =>
    divisoesEntre(inicio, somarMeses(inicio, MESES_MAXIMO - 1)),
  );
  protected readonly carregado = computed(
    () => this.cadastros.carregado() && this.divisoes() !== undefined,
  );

  private readonly mensais = computed(() => {
    const inicio = this.inicio();
    return divisoesFuturas(
      this.cadastros.assinaturas(),
      inicio,
      somarMeses(inicio, MESES_MAXIMO - 1),
    );
  });

  protected readonly meses = computed(() => {
    const meses = preverMeses({
      inicio: this.inicio(),
      divisoes: this.divisoes() ?? [],
      mensais: this.mensais(),
      rendas: this.cadastros.rendas(),
      gastosFixos: somar(this.cadastros.gastosFixos().map((gasto) => gasto.valorCentavos)),
    });
    return meses.map((mes) => ({ ...mes, segmentos: segmentosDo(mes) }));
  });

  /** Todas as barras usam a mesma escala: a fatura mais alta enche a linha. */
  protected readonly maiorFatura = computed(() =>
    Math.max(...this.meses().map((mes) => mes.minhaParte + mes.terceiros), 1),
  );
  protected readonly totalMinhaParte = computed(() =>
    somar(this.meses().map((mes) => mes.minhaParte)),
  );
  protected readonly temParcelas = computed(() => this.meses().some((mes) => mes.segmentos.length));

  protected abrirFatura(ref: Ref): void {
    this.faturaStore.irPara(ref);
    this.router.navigate(['/faturas']);
  }
}

function segmentosDo(mes: { minhaParte: number; terceiros: number }): Segmento[] {
  return [
    { id: EU, nome: 'Minha parte', cor: COR_MINHA, valor: mes.minhaParte },
    { id: 'terceiros', nome: 'Terceiros', cor: COR_TERCEIROS, valor: mes.terceiros },
  ].filter((segmento) => segmento.valor > 0);
}
