<script lang="ts">
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";

  /**
   * Barre d'avertissement d'un force push à confirmer, juste sous la `Toolbar`. Son ancre n'a aucune hauteur et la
   * barre est posée par-dessus le haut du graphe : rien ne bouge entre les deux clics (jamais par `--banner-h`, qui
   * décale les écrans et donc `PushButton`). L'ancre est la zone `aria-live`, présente avant le premier message.
   */
  let { text }: { /** Texte de la barre, ou `null` : pas de barre. */ text: string | null } =
    $props();
</script>

<div class="anchor" aria-live="assertive" aria-atomic="true" data-force-push-live>
  {#if text !== null}
    <p class="bar" data-force-push-warning>
      <TriangleAlert class="alert-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
      <span class="text">{text}</span>
    </p>
  {/if}
</div>

<style>
  .anchor {
    position: relative;
    flex: none;
    height: 0;
  }

  /* Au-dessus du graphe, de son en-tête et de `BranchSidebar` (10 au plus), sous les menus de la `Toolbar` (20 et plus). */
  .bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 15;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    min-height: 36px;
    margin: 0;
    padding: 4px 16px;
    border-bottom: 2px solid var(--warning);
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
  }

  .bar :global(.alert-icon) {
    flex: none;
    color: var(--warning);
  }

  .text {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
