<script module lang="ts">
  /** Dit si un texte tient dans la largeur disponible. */
  export type Fits = (text: string) => boolean;

  let canvas: CanvasRenderingContext2D | null = null;

  /** Mesure sur un canevas : essayer un texte ne remet rien en page, même pour une liste de milliers de fichiers. */
  function fitsIn(node: HTMLElement): Fits {
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(node);
    const font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const width = node.clientWidth;
    return (text) => {
      canvas ??= document.createElement("canvas").getContext("2d")!;
      canvas.font = font;
      return canvas.measureText(text).width <= width;
    };
  }

  const measures = new WeakMap<Element, () => void>();
  let observer: ResizeObserver | undefined;

  /**
   * Appelle `measure` tout de suite (avant l'affichage) puis à chaque changement de largeur. Un seul observateur pour
   * tous les textes : ils sont mesurés ensemble, puis coupés. Un par un, chaque mesure referait la mise en page
   * (13 s pour un commit de 5 000 fichiers).
   */
  function observeWidth(node: Element, measure: () => void) {
    if (typeof ResizeObserver === "undefined") return measure();
    observer ??= new ResizeObserver((entries) => {
      for (const { target } of entries) measures.get(target)?.();
    });
    measures.set(node, measure);
    observer.observe(node);
    return () => {
      measures.delete(node);
      observer?.unobserve(node);
    };
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { on } from "svelte/events";
  import { OVERLAYS, TEXT_FIELDS } from "../overlays";

  /**
   * Texte sur une ligne, coupé s'il manque de place (principe 6 de `docs/ux.md`) : il s'affiche alors entier en
   * infobulle, au survol et au focus clavier. Un texte qui tient n'a ni infobulle ni arrêt de tabulation ; dans un
   * bouton, c'est le focus du bouton qui ouvre l'infobulle. Hors d'une liste, elle reste affichée quand la souris passe
   * dessus ; Échap la ferme sans fermer l'écran (WCAG 1.4.13).
   */
  let {
    text,
    class: name = "",
    mono = false,
    tooltip = true,
    shown,
  }: {
    text: string;
    /** Classe posée sur le texte, pour le retrouver ; l'apparence reste celle d'ici. */
    class?: string;
    /** Police à chasse fixe (chemins). */
    mono?: boolean;
    /** `false` : jamais d'infobulle. */
    tooltip?: boolean;
    /** Ce qui s'affiche à la place du texte coupé en fin ; reçoit `null` quand le texte tient en entier. */
    shown?: Snippet<[Fits | null]>;
  } = $props();

  const uid = $props.id();
  let element: HTMLElement | undefined = $state();
  let tip: HTMLElement | undefined = $state();
  let fits: Fits | null = $state.raw(null);
  let hovered = $state(false);
  let focused = $state(false);
  const cut = $derived(fits !== null);
  const show = $derived(tooltip && cut && (hovered || focused));
  /** Ligne de liste qui reçoit déjà le focus. */
  const row = $derived(element?.closest("button"));
  /** Dans une liste, l'infobulle recouvre les lignes voisines : elle laisse passer la souris. */
  const inList = $derived(!!element?.closest("button, li"));

  $effect(() => {
    void text;
    const node = element;
    if (!node) return;
    return observeWidth(node, () => {
      fits = node.scrollWidth > node.clientWidth ? fitsIn(node) : null;
    });
  });

  $effect(() => {
    const button = row;
    if (!button) return;
    // Un clic donne aussi le focus à la ligne : seul celui du clavier ouvre l'infobulle.
    const offFocus = on(button, "focus", () => (focused = button.matches(":focus-visible")));
    // `on`, pas `addEventListener` : retirer une ligne qui a le focus émet « blur » pendant un calcul de Svelte, qui
    // refuserait alors le changement d'état.
    const offBlur = on(button, "blur", () => (focused = false));
    return () => {
      offFocus();
      offBlur();
    };
  });

  /** Sous le texte, sinon au-dessus, toujours dans la fenêtre : en `fixed`, aucun panneau ne la rogne. */
  function place() {
    if (!element || !tip) return;
    const anchor = element.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const below = anchor.bottom + 6;
    tip.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - width - 8))}px`;
    tip.style.top = `${below + height > innerHeight - 8 ? anchor.top - 6 - height : below}px`;
  }

  /** En capture : lu avant l'écran, qui se fermerait. Un menu ouvert ou un champ garde son propre Échap. */
  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    hovered = false;
    focused = false;
    const inField = event.target instanceof Element && event.target.closest(TEXT_FIELDS);
    if (!inField && !document.querySelector(OVERLAYS)) event.preventDefault();
  }

  $effect(() => {
    void text;
    if (!tip) return;
    place();
    window.addEventListener("keydown", onkeydown, true);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("keydown", onkeydown, true);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  });
</script>

<span
  class="wrap"
  role="presentation"
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
>
  <!-- Arrêt de tabulation seulement quand le texte est coupé et que sa ligne n'en est pas un : le focus le donne entier. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span
    class={["text", name, { mono, replaced: shown }]}
    bind:this={element}
    tabindex={cut && tooltip && !row ? 0 : undefined}
    aria-describedby={show ? `full-text-${uid}` : undefined}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
  >
    {text}
  </span>
  {#if shown}
    <span class={["shown", { mono }]} aria-hidden="true">{@render shown(fits)}</span>
  {/if}
  {#if show}
    <!-- Dans un bouton, l'infobulle répéterait le texte dans le nom du bouton, qui l'a déjà en entier. -->
    <span
      role="tooltip"
      class={["tooltip", { mono, through: inList }]}
      id="full-text-{uid}"
      aria-hidden={row ? "true" : undefined}
      bind:this={tip}
    >
      {text}
    </span>
  {/if}
</span>

<style>
  .wrap {
    position: relative;
    display: block;
    min-width: 0;
  }

  .text {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Le texte complet garde la place, le nom accessible et la mesure ; `shown` est peint par-dessus. */
  .replaced {
    opacity: 0;
  }

  .shown {
    position: absolute;
    inset: 0;
    overflow: hidden;
    white-space: nowrap;
    pointer-events: none;
  }

  .text:focus-visible,
  .text:focus-visible + .shown {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .tooltip {
    position: fixed;
    z-index: 30;
    box-sizing: border-box;
    width: max-content;
    max-width: 480px;
    padding: 3px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    font-weight: 400;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .tooltip.through {
    pointer-events: none;
  }

  /* Comble l'écart entre le texte et l'infobulle : la souris le traverse sans la faire disparaître. */
  .tooltip::before {
    position: absolute;
    right: 0;
    bottom: 100%;
    left: 0;
    height: 8px;
    content: "";
  }
</style>
