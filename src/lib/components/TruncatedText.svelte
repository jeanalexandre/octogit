<script lang="ts">
  import { OVERLAYS, TEXT_FIELDS } from "../overlays";

  /**
   * Texte sur une ligne, coupé en fin s'il manque de place (principe 6 de `docs/ux.md`) : il s'affiche alors entier en
   * infobulle, au survol et au focus clavier. Un texte qui tient n'a ni infobulle ni arrêt de tabulation. L'infobulle
   * reste affichée quand la souris passe dessus, et Échap la ferme sans fermer l'écran (WCAG 1.4.13).
   */
  let {
    text,
    class: name = "",
    mono = false,
  }: {
    text: string;
    /** Classe posée sur le texte, pour le retrouver ; l'apparence reste celle d'ici. */
    class?: string;
    /** Police à chasse fixe (chemins). */
    mono?: boolean;
  } = $props();

  const uid = $props.id();
  let element: HTMLElement | undefined = $state();
  let cut = $state(false);
  let hovered = $state(false);
  let focused = $state(false);
  const show = $derived(cut && (hovered || focused));

  $effect(() => {
    void text;
    const node = element;
    if (!node) return;
    const measure = () => (cut = node.scrollWidth > node.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });

  /** En capture : lu avant l'écran, qui se fermerait. Un menu ouvert ou un champ garde son propre Échap. */
  function onkeydowncapture(event: KeyboardEvent) {
    if (event.key !== "Escape" || !show) return;
    hovered = false;
    focused = false;
    const inField = event.target instanceof Element && event.target.closest(TEXT_FIELDS);
    if (!inField && !document.querySelector(OVERLAYS)) event.preventDefault();
  }
</script>

<svelte:window {onkeydowncapture} />

<span
  class="wrap"
  role="presentation"
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
>
  <!-- Arrêt de tabulation seulement quand le texte est coupé : le focus est le moyen de le lire entier au clavier. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span
    class={["text", name, { mono }]}
    bind:this={element}
    tabindex={cut ? 0 : undefined}
    aria-describedby={show ? `full-text-${uid}` : undefined}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
  >
    {text}
  </span>
  {#if show}
    <span role="tooltip" class={["tooltip", { mono }]} id="full-text-{uid}">{text}</span>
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

  .text:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .tooltip {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 30;
    width: max-content;
    max-width: 480px;
    padding: 3px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    overflow-wrap: anywhere;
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
