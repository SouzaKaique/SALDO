import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { descreverDias, formatarDiaMes, formatarRef } from '../../dominio/datas';
import { formatarDecimos } from '../../dominio/comprometimento';
import { formatarBRL } from '../../dominio/dinheiro';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FaturaStore } from '../../estado/fatura.store';
import { InicioStore } from '../../estado/inicio.store';
import { BarraDivisao } from '../../ui/barra-divisao/barra-divisao';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { Icone } from '../../ui/icone/icone';
import { Logo } from '../../ui/logo/logo';
import { Medidor } from '../../ui/medidor/medidor';
import { Rosca } from '../../ui/rosca/rosca';
import { ValorAnimado } from '../../ui/valor-animado/valor-animado';

@Component({
  selector: 'app-inicio',
  imports: [BarraDivisao, ChipPessoa, Icone, Logo, Medidor, Rosca, RouterLink, ValorAnimado],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  protected readonly store = inject(InicioStore);
  protected readonly cadastros = inject(CadastrosStore);
  protected readonly faturaStore = inject(FaturaStore);
  protected readonly mes = computed(() => formatarRef(this.store.ref()));
  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarDecimos = formatarDecimos;
  protected readonly descreverDias = descreverDias;
  protected readonly formatarDiaMes = formatarDiaMes;
}
