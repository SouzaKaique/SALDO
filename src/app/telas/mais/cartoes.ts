import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { excluirCartao, salvarCartao } from '../../dados/faturas.repo';
import { CORES } from '../../dados/iniciais';
import { novoId } from '../../dados/ids';
import { Cartao } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { EscolherCor } from '../../ui/escolher-cor/escolher-cor';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-cartoes',
  imports: [CampoValor, EscolherCor, Icone, RouterLink, Sheet],
  templateUrl: './cartoes.html',
  styleUrl: './cadastro.scss',
})
export class Cartoes {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild(Sheet);

  protected readonly cores = CORES;
  protected readonly dias = Array.from({ length: 31 }, (_, i) => i + 1);
  /** Cópia do cartão aberto no formulário. */
  protected readonly edicao = signal<Cartao | null>(null);
  protected readonly aviso = signal('');
  protected readonly existente = computed(() =>
    this.cadastros.cartoes().find((cartao) => cartao.id === this.edicao()?.id),
  );
  protected readonly mudouDias = computed(() => {
    const antes = this.existente();
    const agora = this.edicao();
    return (
      !!antes &&
      !!agora &&
      (antes.diaFechamento !== agora.diaFechamento || antes.diaVencimento !== agora.diaVencimento)
    );
  });
  protected readonly erro = computed(() => {
    const cartao = this.edicao();
    if (cartao && cartao.diaFechamento === cartao.diaVencimento) {
      return 'O fechamento e o vencimento precisam ser em dias diferentes.';
    }
    return '';
  });

  protected abrir(cartao?: Cartao): void {
    this.aviso.set('');
    this.edicao.set(
      cartao
        ? { ...cartao }
        : {
            id: novoId(),
            nome: '',
            bandeira: '',
            limiteCentavos: 0,
            diaFechamento: 1,
            diaVencimento: 8,
            cor: CORES[this.cadastros.cartoes().length % CORES.length],
          },
    );
  }

  protected mudar(campos: Partial<Cartao>): void {
    this.edicao.update((cartao) => cartao && { ...cartao, ...campos });
  }

  protected async salvar(): Promise<void> {
    const cartao = this.edicao()!;
    await salvarCartao({
      ...cartao,
      nome: cartao.nome.trim(),
      bandeira: cartao.bandeira.trim(),
    });
    this.toasts.confirmar('Cartão salvo');
    this.sheet()?.fechar();
  }

  protected async excluir(): Promise<void> {
    const cartao = this.existente()!;
    if (!(await excluirCartao(cartao.id))) {
      this.aviso.set('Este cartão tem compras ou assinaturas, então não pode ser excluído.');
      return;
    }
    this.toasts.confirmar('Cartão excluído', () => salvarCartao(cartao));
    this.sheet()?.fechar();
  }
}
