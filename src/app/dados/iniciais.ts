import { FAIXAS_PADRAO } from '../dominio/comprometimento';
import { CATEGORIA_OUTROS, Cartao, Categoria, Config, Renda } from '../dominio/modelos';

export const CARTAO_INICIAL: Cartao = {
  id: 'nubank',
  nome: 'Nubank',
  bandeira: 'Mastercard',
  limiteCentavos: 0,
  diaFechamento: 1,
  diaVencimento: 8,
  cor: '#B07CFF',
};

export const RENDA_INICIAL: Renda = {
  id: 'salario',
  descricao: 'Salário',
  valorCentavos: 137276,
  recorrente: true,
  diaRecebimento: 5,
};

export const CONFIG_INICIAL: Config = {
  id: 'config',
  tema: 'escuro',
  faixasAlerta: FAIXAS_PADRAO,
};

/** Cores das pessoas, distintas entre si e da tangerina (que é sempre a minha parte). */
export const CORES = [
  '#5B8CFF',
  '#B07CFF',
  '#2EC4D6',
  '#FF7AB6',
  '#A3D94B',
  '#D9B38C',
  '#3F9C9C',
  '#9FB3C8',
];

export const ICONES_CATEGORIA = [
  'cup-hot',
  'cart3',
  'car-front',
  'play-btn',
  'bag',
  'house',
  'heart-pulse',
  'controller',
  'book',
  'airplane',
  'gift',
  'tag',
] as const;

export const CATEGORIAS_INICIAIS: Categoria[] = [
  { id: 'alimentacao', nome: 'Alimentação', icone: 'cup-hot', cor: '#FFC24B' },
  { id: 'mercado', nome: 'Mercado', icone: 'cart3', cor: '#A3D94B' },
  { id: 'transporte', nome: 'Transporte', icone: 'car-front', cor: '#5B8CFF' },
  { id: 'assinaturas', nome: 'Assinaturas', icone: 'play-btn', cor: '#B07CFF' },
  { id: 'compras', nome: 'Compras', icone: 'bag', cor: '#FF7AB6' },
  { id: 'casa', nome: 'Casa', icone: 'house', cor: '#D9B38C' },
  { id: 'saude', nome: 'Saúde', icone: 'heart-pulse', cor: '#2EC4D6' },
  { id: 'lazer', nome: 'Lazer', icone: 'controller', cor: '#3DDC97' },
  { id: 'educacao', nome: 'Educação', icone: 'book', cor: '#3F9C9C' },
  { id: CATEGORIA_OUTROS, nome: 'Outros', icone: 'tag', cor: '#9FB3C8' },
];
