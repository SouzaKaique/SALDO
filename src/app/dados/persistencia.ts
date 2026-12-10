/**
 * Por padrão o navegador pode apagar os dados de um site se faltar espaço.
 * Este pedido marca os do Saldo como permanentes. O navegador decide se aceita
 * (instalar o app ajuda), por isso o backup continua sendo a garantia.
 */
export async function pedirArmazenamentoPermanente(): Promise<void> {
  // Só existe em HTTPS ou localhost.
  if (!navigator.storage?.persist || (await navigator.storage.persisted())) return;
  await navigator.storage.persist();
}
