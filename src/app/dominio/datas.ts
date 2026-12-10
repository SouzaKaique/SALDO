import { DataISO, Ref } from './modelos';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// O locale "en-CA" já devolve a data como AAAA-MM-DD.
const HOJE_SP = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function hojeISO(agora: Date = new Date()): DataISO {
  return HOJE_SP.format(agora);
}

export function mesDe(data: DataISO): Ref {
  return data.slice(0, 7);
}

export function somarMeses(ref: Ref, quantidade: number): Ref {
  const [ano, mes] = ref.split('-').map(Number);
  const indice = ano * 12 + (mes - 1) + quantidade;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

/** Dia dentro do mês, sem passar do último dia: dia 31 em fevereiro vira 28 ou 29. */
export function dataNoMes(ref: Ref, dia: number): DataISO {
  const [ano, mes] = ref.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ref}-${String(Math.min(dia, ultimoDia)).padStart(2, '0')}`;
}

export function diasEntre(inicio: DataISO, fim: DataISO): number {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000);
}

/** "2027-01-08" → "08/01/2027" */
export function formatarData(data: DataISO): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "2027-01-08" → "08/01" */
export function formatarDiaMes(data: DataISO): string {
  return formatarData(data).slice(0, 5);
}

/** "2027-01" → "jan/2027" */
export function formatarRef(ref: Ref): string {
  const [ano, mes] = ref.split('-');
  return `${MESES[Number(mes) - 1]}/${ano}`;
}

/** "hoje", "amanhã", "em 5 dias", "há 2 dias" */
export function descreverDias(dias: number): string {
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  if (dias === -1) return 'ontem';
  return dias > 0 ? `em ${dias} dias` : `há ${-dias} dias`;
}
