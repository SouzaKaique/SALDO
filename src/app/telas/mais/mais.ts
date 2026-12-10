import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { lancarAssinaturas } from '../../dados/assinaturas.repo';
import { exportarDados, registrarBackupFeito, restaurarDados } from '../../dados/backup.repo';
import { Backup, lerBackup } from '../../dominio/backup';
import { formatarData, hojeISO } from '../../dominio/datas';
import { Tema } from '../../dominio/modelos';
import { ConfigStore } from '../../estado/config.store';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-mais',
  imports: [Icone, RouterLink, Sheet],
  templateUrl: './mais.html',
  styles: `
    section {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
  `,
})
export class Mais {
  protected readonly config = inject(ConfigStore);
  private readonly toasts = inject(ToastService);

  protected readonly paginas = [
    { rota: '/importar', nome: 'Importar OFX', icone: 'upload' },
    { rota: '/relatorio', nome: 'Relatório mensal', icone: 'bar-chart' },
    { rota: '/mais/assinaturas', nome: 'Assinaturas', icone: 'arrow-repeat' },
    { rota: '/mais/cartoes', nome: 'Cartões', icone: 'credit-card' },
    { rota: '/mais/renda', nome: 'Renda e gastos fixos', icone: 'wallet2' },
    { rota: '/mais/categorias', nome: 'Categorias e limites', icone: 'tag' },
    { rota: '/mais/regras', nome: 'Regras automáticas', icone: 'sliders' },
    { rota: '/mais/alertas', nome: 'Alertas e cobrança', icone: 'bell' },
  ];
  protected readonly temas: { id: Tema; nome: string }[] = [
    { id: 'escuro', nome: 'Escuro' },
    { id: 'claro', nome: 'Claro' },
    { id: 'sistema', nome: 'Igual ao sistema' },
  ];

  protected readonly ultimoBackup = computed(() => {
    const data = this.config.config().ultimoBackup;
    return data ? `Último backup em ${formatarData(data)}.` : 'Você ainda não fez nenhum backup.';
  });

  protected readonly erro = signal('');
  /** Arquivo lido e conferido, esperando a confirmação. */
  protected readonly paraRestaurar = signal<Backup | null>(null);
  protected readonly resumoBackup = computed(() => {
    const backup = this.paraRestaurar();
    if (!backup) return '';
    const { compras, pessoas, recebimentos } = backup.dados;
    const feitoEm = formatarData(hojeISO(new Date(backup.exportadoEm)));
    return `Feito em ${feitoEm}: ${compras.length} compras, ${pessoas.length} pessoas e ${recebimentos.length} recebimentos.`;
  });

  protected async exportar(): Promise<void> {
    await registrarBackupFeito();
    const texto = JSON.stringify(await exportarDados());
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `saldo-backup-${hojeISO()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.toasts.confirmar('Backup salvo nos seus downloads');
  }

  protected async escolher(campo: HTMLInputElement): Promise<void> {
    const arquivo = campo.files?.[0];
    campo.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    this.erro.set('');
    try {
      this.paraRestaurar.set(lerBackup(await arquivo.text()));
    } catch (erro) {
      this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível ler o arquivo.');
    }
  }

  protected async restaurar(sheet: Sheet): Promise<void> {
    try {
      await restaurarDados(this.paraRestaurar()!);
      await lancarAssinaturas(); // o backup pode ser de uma fatura atrás
      this.toasts.confirmar('Backup restaurado');
    } catch {
      this.erro.set('Não foi possível restaurar. Seus dados atuais continuam como estavam.');
    }
    sheet.fechar();
  }
}
