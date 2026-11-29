<script lang="ts">
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  /**
   * Bouton d'action carré de la `Toolbar` : 56 px, libellé de 10 px au-dessus d'une icône de 24 px. Désactivé, il
   * reste focalisable (`aria-disabled`) et sa raison s'affiche en infobulle `role="tooltip"`, au survol et au focus
   * clavier ; aucune ligne de message dans le bouton. `badge` se pose dans le coin bas droit, hors du bouton (une
   * cible à part, comme le chevron de Fetch / Pull).
   */
  let {
    label,
    icon,
    badge,
    inactive = false,
    busy = false,
    reason = null,
    onclick,
    ...rest
  }: Omit<HTMLButtonAttributes, "children" | "onclick" | "class"> & {
    /** Libellé affiché en texte, nom accessible du bouton. */
    label: string;
    /** Icône de 24 px au trait de 1,8 px, sous le libellé. */
    icon: Snippet;
    badge?: Snippet;
    /** Bouton désactivé (`aria-disabled`) : un clic ne lance rien. */
    inactive?: boolean;
    /** Action en cours : une icône en rotation remplace l'icône (le parent donne le libellé). */
    busy?: boolean;
    /** Raison du bouton désactivé, en infobulle ; `null` : pas d'infobulle. */
    reason?: string | null;
    onclick?: () => void;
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
    {...rest}
    aria-disabled={inactive}
    aria-busy={busy}
    aria-describedby={showTip ? `square-tip-${uid}` : undefined}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
    onclick={() => {
      if (!inactive) onclick?.();
    }}
  >
    <span class="label">{label}</span>
    <span class="icon" aria-hidden="true">
      {#if busy}
        <span class="spin"><RefreshCw size={24} strokeWidth={1.8} /></span>
      {:else}
        {@render icon()}
      {/if}
    </span>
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
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    box-sizing: border-box;
    width: 56px;
    height: 56px;
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    box-shadow: var(--halo-brand);
  }

  .square:hover {
    background: var(--selection);
  }

  .square:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
    box-shadow: var(--halo-brand), var(--halo-focus);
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

  /* Réécriture : bordure pointillée de 2 px (pas la couleur seule). */
  .square[data-force] {
    border: 2px dashed var(--warning);
  }

  .label {
    font-size: 10px;
    line-height: 12px;
    white-space: nowrap;
  }

  .icon {
    display: inline-flex;
    width: 24px;
    height: 24px;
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
