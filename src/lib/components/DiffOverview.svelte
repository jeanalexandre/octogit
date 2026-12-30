<script lang="ts">
  import { marksOf, type Row } from "../diffMap";

  /**
   * Bande d'aperçu d'un `DiffView` : toute la hauteur du diff, ses lignes modifiées et la partie affichée. Elle remplace
   * la barre de défilement verticale. À la souris seulement : Previous hunk et Next hunk servent au clavier.
   */
  let {
    rows,
    from,
    to,
    ongrab,
    ondrag,
    onwheel,
  }: {
    rows: Row[];
    /** Rangs du haut et du bas de la partie affichée. */
    from: number;
    to: number;
    /** Appui sur la bande, à ce rang du diff. */
    ongrab: (row: number) => void;
    /** La souris, toujours pressée, est maintenant à ce rang. */
    ondrag: (row: number) => void;
    /** Molette ou trackpad au-dessus de la bande : c'est au diff de défiler. */
    onwheel: (event: WheelEvent) => void;
  } = $props();

  /** Hauteur minimale du cadre, en px : il reste visible et saisissable sur un très long diff. */
  const MIN_FRAME = 10;

  let height = $state(0);
  let dragging = false;

  const marks = $derived(marksOf(rows, height));
  const scale = $derived(height / rows.length);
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

  function rowOf(event: PointerEvent & { currentTarget: HTMLElement }) {
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    return Math.min(Math.max(y / scale, 0), rows.length);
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
    ongrab(rowOf(event));
  }}
  onpointermove={(event) => {
    if (dragging) ondrag(rowOf(event));
  }}
  onpointerup={() => (dragging = false)}
  onpointercancel={() => (dragging = false)}
  {onwheel}
>
  {#each ["removed", "added"] as const as kind (kind)}
    {#each marks[kind] as mark, i (i)}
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

  .frame {
    position: absolute;
    inset-inline: 0;
    box-sizing: border-box;
    border: 1px solid var(--ink);
    border-radius: 3px;
    background: color-mix(in srgb, var(--ink) 14%, transparent);
  }
</style>
