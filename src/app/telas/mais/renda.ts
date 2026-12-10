import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { db } from '../../dados/banco';
import { novoId } from '../../dados/ids';
import { formatarData } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { CATEGORIA_OUTROS, GastoFixo, Renda } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { RelogioService } from '../../estado/relogio.service';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

type Tipo = 'fixa' | 'extra' | 'gasto';

/** O formulário é o mesmo para renda e gasto; só mudam os textos e onde grava. */
interface Edicao {
  tipo: Tipo;
  id: string;
  novo: boolean;
  descricao: string;
  valor: number;
  dia: number;
  data: string;
  categoriaId: string;
}

const NOMES: Record<Tipo, string> = {
  fixa: 'renda mensal',
  extra: 'renda extra',
  gasto: 'gasto fixo',
};

@Component({
  selector: 'app-renda',
  imports: [CampoValor, Icone, RouterLink, Sheet],
  templateUrl: './renda.html',
  styleUrl: './cadastro.scss',
})
export class RendaGastos {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly relogio = inject(RelogioService);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild(Sheet);

  protected readonly formatarBRL = formatarBRL;
  protected readonly dias = Array.from({ length: 31 }, (_, i) => i + 1);
  protected readonly edicao = signal<Edicao | null>(null);
  protected readonly titulo = computed(() => {
    const edicao = this.edicao();
    if (!edicao) return '';
    if (!edicao.novo) return `Editar ${NOMES[edicao.tipo]}`;
    return edicao.tipo === 'gasto' ? 'Novo gasto fixo' : `Nova ${NOMES[edicao.tipo]}`;
  });
  protected readonly valido = computed(() => {
    const e = this.edicao();
    return !!e && !!e.descricao.trim() && e.valor > 0 && (e.tipo !== 'extra' || !!e.data);
  });

  protected detalheRenda(renda: Renda): string {
    return renda.recorrente
      ? `Todo dia ${renda.diaRecebimento ?? 1}`
      : `Só em ${formatarData(renda.data ?? '')}`;
  }

  protected nova(tipo: Tipo): void {
    this.edicao.set({
      tipo,
      id: novoId(),
      novo: true,
      descricao: '',
      valor: 0,
      dia: 5,
      data: this.relogio.hoje(),
      categoriaId: CATEGORIA_OUTROS,
    });
  }

  protected editarRenda(renda: Renda): void {
    this.edicao.set({
      tipo: renda.recorrente ? 'fixa' : 'extra',
      id: renda.id,
      novo: false,
      descricao: renda.descricao,
      valor: renda.valorCentavos,
      dia: renda.diaRecebimento ?? 1,
      data: renda.data ?? this.relogio.hoje(),
      categoriaId: CATEGORIA_OUTROS,
    });
  }

  protected editarGasto(gasto: GastoFixo): void {
    this.edicao.set({
      tipo: 'gasto',
      id: gasto.id,
      novo: false,
      descricao: gasto.descricao,
      valor: gasto.valorCentavos,
      dia: gasto.diaVencimento,
      data: '',
      categoriaId: gasto.categoriaId,
    });
  }

  protected mudar(campos: Partial<Edicao>): void {
    this.edicao.update((edicao) => edicao && { ...edicao, ...campos });
  }

  protected async salvar(): Promise<void> {
    const { tipo, id, descricao, valor, dia, data, categoriaId } = this.edicao()!;
    const comuns = { id, descricao: descricao.trim(), valorCentavos: valor };
    if (tipo === 'gasto') {
      await db.gastosFixos.put({ ...comuns, diaVencimento: dia, categoriaId });
    } else if (tipo === 'fixa') {
      await db.rendas.put({ ...comuns, recorrente: true, diaRecebimento: dia });
    } else {
      await db.rendas.put({ ...comuns, recorrente: false, data });
    }
    this.toasts.confirmar('Salvo');
    this.sheet()?.fechar();
  }

  protected async excluir(): Promise<void> {
    const { tipo, id } = this.edicao()!;
    if (tipo === 'gasto') {
      const gasto = await db.gastosFixos.get(id);
      await db.gastosFixos.delete(id);
      this.toasts.confirmar('Gasto fixo excluído', async () => {
        if (gasto) await db.gastosFixos.put(gasto);
      });
    } else {
      const renda = await db.rendas.get(id);
      await db.rendas.delete(id);
      this.toasts.confirmar('Renda excluída', async () => {
        if (renda) await db.rendas.put(renda);
      });
    }
    this.sheet()?.fechar();
  }
}
