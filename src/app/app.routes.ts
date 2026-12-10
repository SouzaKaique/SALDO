import { Routes } from '@angular/router';
import { Inicio } from './telas/inicio/inicio';

export const routes: Routes = [
  // O Início vem no pacote principal; as outras telas são baixadas ao abrir.
  { path: '', title: 'Início', component: Inicio },
  {
    path: 'faturas',
    title: 'Faturas',
    loadComponent: () => import('./telas/faturas/faturas').then((m) => m.Faturas),
  },
  {
    path: 'pessoas',
    title: 'Pessoas',
    loadComponent: () => import('./telas/pessoas/pessoas').then((m) => m.Pessoas),
  },
  {
    path: 'pessoas/:id',
    title: 'Pessoa',
    loadComponent: () => import('./telas/pessoas/pessoa-detalhe').then((m) => m.PessoaDetalhe),
  },
  {
    path: 'mais',
    title: 'Mais',
    loadComponent: () => import('./telas/mais/mais').then((m) => m.Mais),
  },
  {
    path: 'mais/cartoes',
    title: 'Cartões',
    loadComponent: () => import('./telas/mais/cartoes').then((m) => m.Cartoes),
  },
  {
    path: 'mais/categorias',
    title: 'Categorias',
    loadComponent: () => import('./telas/mais/categorias').then((m) => m.Categorias),
  },
  {
    path: 'mais/renda',
    title: 'Renda e gastos fixos',
    loadComponent: () => import('./telas/mais/renda').then((m) => m.RendaGastos),
  },
  {
    path: 'mais/alertas',
    title: 'Alertas e cobrança',
    loadComponent: () => import('./telas/mais/alertas').then((m) => m.Alertas),
  },
  {
    path: 'proximos-meses',
    title: 'Próximos meses',
    loadComponent: () =>
      import('./telas/parcelas-futuras/parcelas-futuras').then((m) => m.ParcelasFuturas),
  },
  {
    path: 'mais/regras',
    title: 'Regras automáticas',
    loadComponent: () => import('./telas/mais/regras').then((m) => m.Regras),
  },
  {
    path: 'importar',
    title: 'Importar OFX',
    loadComponent: () => import('./telas/importar-ofx/importar-ofx').then((m) => m.ImportarOfx),
  },
  {
    path: 'mais/assinaturas',
    title: 'Assinaturas',
    loadComponent: () => import('./telas/mais/assinaturas').then((m) => m.Assinaturas),
  },
  {
    path: 'relatorio',
    title: 'Relatório mensal',
    loadComponent: () => import('./telas/relatorio/relatorio').then((m) => m.Relatorio),
  },
  {
    path: 'busca',
    title: 'Buscar',
    loadComponent: () => import('./telas/busca/busca').then((m) => m.BuscaTela),
  },
  { path: '**', redirectTo: '' },
];
