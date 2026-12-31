<script lang="ts">
  import type { Mark } from "../diffMap";

  /**
   * Bande d'aperçu d'un `DiffView` ou d'un `ConflictPane` : toute la hauteur du texte, ses marques et la partie affichée.
   * Elle remplace la barre de défilement verticale. À la souris seulement : les flèches de bloc servent au clavier.
   */
  let {
    total,
    marks: marksIn,
    from,
    to,
    ongrab,
    ondrag,
    onpick,
    onwheel,
  }: {
    /** Nombre de rangs que la bande représente. */
    total: number;
    /** Marques de chaque sorte pour une bande de cette hauteur ; la dernière sorte se peint sur les autres. */
    marks: (height: number) => Partial<Record<"removed" | "added" | "resolved" | "todo", Mark[]>>;
    /** Rangs du haut et du bas de la partie affichée. */
    from: number;
    to: number;
    /** Appui sur la bande, à ce rang. */
    ongrab: (row: number) => void;
    /** La souris, toujours pressée, est maintenant à ce rang. */
    ondrag: (row: number) => void;
    /** Clic, sans glisser, sur la marque de ce bloc. */
    onpick?: (block: number) => void;
    /** Molette ou trackpad au-dessus de la bande : c'est au texte de défiler. */
    onwheel: (event: WheelEvent) => void;
  } = $props();

  /** Hauteur minimale du cadre, en px : il reste visible et saisissable sur un très long texte. */
  const MIN_FRAME = 10;

  /** Écart toléré, en px, entre un clic et une marque, et entre un clic et un glissé. */
  const SLOP = 3;

  let height = $state(0);
  let dragging = false;
  /** Appui sur la marque d'un bloc : un clic, ou le début d'un glissé si la souris s'éloigne. */
  let pressed: { y: number; row: number; block: number } | null = null;

  const marks = $derived(marksIn(height));
  const scale = $derived(height / total);
  const frame = $derived.by(() => {
    const size = Math.min(Math.max((to - from) * scale, MIN_FRAME), height);
    const top = ((from + to) / 2) * scale - size / 2;
    return { top: Math.min(Math.max(top, 0), height - size), size };
  });

  /** Garde `height` à la hauteur de la bande ; sans `ResizeObserver` (tests), une lecture. */
  function measure(node: HTMLElement) {
    height = node.clientHeight;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => (height = node.clientHeight));
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  const yOf = (event: PointerEvent & { currentTarget: HTMLElement }) =>
    event.clientY - event.currentTarget.getBoundingClientRect().top;
  const rowOf = (y: number) => Math.min(Math.max(y / scale, 0), total);

  /** Bloc de la marque la plus proche de `y`, à `SLOP` px près : une marque ne fait parfois que 2 px. */
  function blockAt(y: number) {
    const away = ({ top, height }: Mark) => Math.max(top - y, y - top - height, 0);
    const [mark] = Object.values(marks)
      .flat()
      .filter((mark) => mark.block !== undefined && away(mark) <= SLOP)
      .sort((a, b) => away(a) - away(b));
    return mark?.block;
  }
</script>

<div
  class="overview"
  aria-hidden="true"
  use:measure
  onpointerdown={(event) => {
    if (event.button !== 0) return;
    // Le glissé continue hors de la bande.
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging = true;
    const y = yOf(event);
    const block = blockAt(y);
    pressed = block === undefined ? null : { y, row: rowOf(y), block };
    if (!pressed) ongrab(rowOf(y));
  }}
  onpointermove={(event) => {
    if (!dragging) return;
    const y = yOf(event);
    if (pressed) {
      if (Math.abs(y - pressed.y) <= SLOP) return;
      ongrab(pressed.row);
      pressed = null;
    }
    ondrag(rowOf(y));
  }}
  onpointerup={() => {
    if (pressed) onpick?.(pressed.block);
    pressed = null;
    dragging = false;
  }}
  onpointercancel={() => {
    pressed = null;
    dragging = false;
  }}
  {onwheel}
>
  {#each Object.entries(marks) as [kind, list] (kind)}
    {#each list as mark, i (i)}
      <div
        class="mark"
        data-mark={kind}
        style:top="{mark.top}px"
        style:height="{mark.height}px"
      ></div>
    {/each}
  {/each}
  <div class="frame" style:top="{frame.top}px" style:height="{frame.size}px"></div>
</div>

<style>
  .overview {
    position: relative;
    flex: none;
    width: 16px;
    overflow: hidden;
    box-shadow: inset 1px 0 0 var(--border);
    touch-action: none;
  }

  .mark {
    position: absolute;
    width: 50%;
  }

  .mark[data-mark="removed"] {
    left: 0;
    background: var(--danger);
  }

  .mark[data-mark="added"] {
    right: 0;
    background: var(--success);
  }

  /* Un bloc de conflit : à résoudre sur toute la largeur, résolu sur la moitié droite. */
  .mark[data-mark="todo"] {
    width: 100%;
    background: var(--warning);
  }

  .mark[data-mark="resolved"] {
    right: 0;
    background: var(--success);
  }

  .frame {
    position: absolute;
    inset-inline: 0;
    box-sizing: border-box;
    border: 1px solid var(--ink);
    border-radius: 3px;
    background: color-mix(in srgb, var(--ink) 14%, transparent);
  }
</style>
