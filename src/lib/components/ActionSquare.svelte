<script lang="ts">
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  /**
   * Bouton d'action de la `Toolbar` : rectangle de 32 px de haut (la hauteur de `SearchBox`), icône de 16 px devant
   * un libellé de 12 px sur une seule ligne, 10 px de marge intérieure de chaque côté. Désactivé, il reste
   * focalisable (`aria-disabled`) et sa raison s'affiche en infobulle `role="tooltip"`, au survol et au focus
   * clavier ; aucune ligne de message dans le bouton. `badge` se pose à droite du libellé, hors du bouton (une
   * cible à part, comme le chevron de Fetch / Pull) ; le bouton lui réserve la place.
   */
  let {
    label,
    icon,
    badge,
    inactive = false,
    busy = false,
    reason = null,
    danger = false,
    armed = false,
    onclick,
    ...rest
  }: Omit<HTMLButtonAttributes, "children" | "onclick" | "class"> & {
    /** Libellé affiché en texte, nom accessible du bouton. */
    label: string;
    /** Icône de 16 px au trait de 1,8 px, devant le libellé. */
    icon: Snippet;
    badge?: Snippet;
    /** Bouton désactivé (`aria-disabled`) : un clic ne lance rien. */
    inactive?: boolean;
    /** Action en cours : une icône en rotation remplace l'icône (le parent donne le libellé). */
    busy?: boolean;
    /** Raison du bouton désactivé, en infobulle ; `null` : pas d'infobulle. */
    reason?: string | null;
    /** Bouton bloqué : un point `danger` sur son coin (décoratif, jamais la seule indication). */
    danger?: boolean;
    /** Le prochain clic lance un geste destructeur : fond `danger`, texte `on-label`. */
    armed?: boolean;
    onclick?: (event: MouseEvent) => void;
  } = $props();

  const uid = $props.id();
  let hovered = $state(false);
  let focused = $state(false);
  const showTip = $derived(reason !== null && !busy && (hovered || focused));
</script>

<span
  class="square-wrap"
  role="presentation"
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
>
  <button
    type="button"
    class="square"
    class:with-badge={!!badge}
    class:armed
    {...rest}
    aria-disabled={inactive}
    aria-busy={busy}
    aria-describedby={showTip ? `square-tip-${uid}` : undefined}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
    onclick={(event) => {
      if (!inactive) onclick?.(event);
    }}
  >
    <span class="icon" aria-hidden="true">
      {#if busy}
        <span class="spin"><LoaderCircle size={16} strokeWidth={1.8} /></span>
      {:else}
        {@render icon()}
      {/if}
    </span>
    <span class="label">{label}</span>
    {#if danger}
      <span class="danger-dot" data-danger-dot aria-hidden="true"></span>
    {/if}
  </button>
  {@render badge?.()}
  {#if showTip}
    <span role="tooltip" class="tooltip" id="square-tip-{uid}">{reason}</span>
  {/if}
</span>

<style>
  .square-wrap {
    position: relative;
    display: inline-flex;
    flex: none;
  }

  .square {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 6px;
    box-sizing: border-box;
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--border-strong);
    position: relative;
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    box-shadow: var(--halo-brand);
  }

  /* Place du chevron (16 px) et de son écart (6 px) à droite du libellé. */
  .square.with-badge {
    padding-right: 32px;
  }

  .square:hover {
    background: var(--selection);
  }

  .square:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
    box-shadow: var(--halo-brand), var(--halo-focus);
  }

  /* Aussi sous la souris, qui n'a pas quitté le bouton depuis le premier clic. */
  .square.armed,
  .square.armed:hover {
    border-color: var(--danger);
    background: var(--danger);
    color: var(--on-label);
    box-shadow: var(--halo-danger);
  }

  .square.armed:focus-visible {
    box-shadow: var(--halo-danger), var(--halo-focus);
  }

  .square[aria-disabled="true"] {
    border-color: var(--border);
    background: var(--surface);
    color: var(--muted);
    cursor: default;
    box-shadow: none;
  }

  .square[aria-disabled="true"]:focus-visible {
    box-shadow: var(--halo-focus);
  }

  /* Bloqué : point `danger` sur le coin haut droit ; la raison reste dite par l'infobulle et le nom accessible. */
  .danger-dot {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
  }

  .label {
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
  }

  .icon {
    display: inline-flex;
    flex: none;
    width: 16px;
    height: 16px;
  }

  .spin {
    display: inline-flex;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }

  .tooltip {
    position: absolute;
    top: calc(100% + 6px);
    left: 50%;
    z-index: 30;
    transform: translateX(-50%);
    padding: 3px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    white-space: nowrap;
  }
</style>
