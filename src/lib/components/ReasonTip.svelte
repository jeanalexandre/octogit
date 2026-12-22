<script module lang="ts">
  /** Attributs à poser sur le bouton désactivé : le focus clavier ouvre l'infobulle, `aria-describedby` la relie. */
  export type TipAttributes = {
    "aria-describedby": string | undefined;
    onfocus: () => void;
    onblur: () => void;
  };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Infobulle de la raison d'un bouton désactivé (`aria-disabled`, jamais `disabled` : le focus clavier reste sur le
   * bouton). `<span role="tooltip">` écrit à la main, au survol et au focus clavier ; `reason` à `null` : rien à dire.
   * Le bouton reste celui de l'appelant, qui étale les attributs reçus sur lui.
   */
  let {
    reason,
    placement = "above",
    align = "center",
    children,
  }: {
    /** Raison à lire en infobulle, ou `null`. */
    reason: string | null;
    /** Côté du bouton où s'ouvre l'infobulle (`below` pour un bouton collé au bord haut de la fenêtre). */
    placement?: "above" | "below";
    /** `end` : l'infobulle s'aligne sur le bord droit du bouton et s'ouvre vers la gauche (bouton collé au bord droit). */
    align?: "center" | "end";
    children: Snippet<[TipAttributes]>;
  } = $props();

  const uid = $props.id();
  let hovered = $state(false);
  let focused = $state(false);
  const show = $derived(reason !== null && (hovered || focused));
</script>

<span
  class="tip-wrap"
  role="presentation"
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
>
  {@render children({
    "aria-describedby": show ? `reason-tip-${uid}` : undefined,
    onfocus: () => (focused = true),
    onblur: () => (focused = false),
  })}
  {#if show}
    <span
      role="tooltip"
      class="tooltip"
      class:below={placement === "below"}
      class:end={align === "end"}
      id="reason-tip-{uid}"
    >
      {reason}
    </span>
  {/if}
</span>

<style>
  .tip-wrap {
    position: relative;
    display: block;
  }

  .tooltip {
    position: absolute;
    bottom: calc(100% + 6px);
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

  .tooltip.end {
    right: 0;
    left: auto;
    transform: none;
  }

  .tooltip.below {
    top: calc(100% + 6px);
    bottom: auto;
  }
</style>
