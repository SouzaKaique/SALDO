// Roda antes de todos os testes: um IndexedDB em memória, que o Dexie usa como
// se fosse o do navegador. Precisa vir antes de o Dexie ser carregado.
import 'fake-indexeddb/auto';
