/** Distância em que o dedo decide entre rolar a página e deslizar. */
const FOLGA = 8;
/** Faixa nas laterais deixada para o gesto "voltar" do próprio celular. */
const BORDA = 20;

export interface AoArrastar {
  /** Chamado a cada movimento, com a distância em px (negativa = esquerda). */
  mover: (dx: number) => void;
  soltar: (dx: number) => void;
}

/**
 * Acompanha um dedo deslizando na horizontal. O elemento precisa de
 * `touch-action: pan-y`: o navegador cuida da rolagem vertical e, quando ela
 * começa, cancela o arrasto sozinho.
 *
 * Usa addEventListener direto, e não eventos do template, para o Angular não
 * redesenhar a tela a cada pixel. Devolve a função que desliga tudo.
 */
export function ligarArrasto(elemento: HTMLElement, { mover, soltar }: AoArrastar): () => void {
  const controle = new AbortController();
  const opcoes = { signal: controle.signal };
  let inicio: { x: number; y: number; id: number } | null = null;
  let deslizando = false;
  let dx = 0;

  const terminar = (valor: number) => {
    const estava = deslizando;
    inicio = null;
    deslizando = false;
    dx = 0;
    if (estava) soltar(valor);
  };

  elemento.addEventListener(
    'pointerdown',
    (evento) => {
      const naBorda = evento.clientX < BORDA || evento.clientX > innerWidth - BORDA;
      if (evento.pointerType === 'mouse' || !evento.isPrimary || naBorda) return;
      inicio = { x: evento.clientX, y: evento.clientY, id: evento.pointerId };
    },
    opcoes,
  );
  elemento.addEventListener(
    'pointermove',
    (evento) => {
      if (!inicio || evento.pointerId !== inicio.id) return;
      dx = evento.clientX - inicio.x;
      if (!deslizando) {
        const dy = Math.abs(evento.clientY - inicio.y);
        if (Math.max(Math.abs(dx), dy) < FOLGA) return;
        if (dy > Math.abs(dx)) {
          inicio = null;
          return;
        }
        deslizando = true;
        elemento.setPointerCapture(evento.pointerId);
      }
      mover(dx);
    },
    opcoes,
  );
  elemento.addEventListener('pointerup', () => terminar(dx), opcoes);
  elemento.addEventListener('pointercancel', () => terminar(0), opcoes);
  return () => controle.abort();
}
