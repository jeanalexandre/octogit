<script lang="ts">
  /**
   * Bandeau d'une version plus récente (S-114) : « Octogit 1.3.0 is available. », « What's new » (S-115, ouvre
   * `ChangelogDialog`), `Open release page` (navigateur par défaut) et fermeture ×. État durable, jamais un `Toast`. Rien n'est téléchargé ni installé : aucun bouton
   * d'installation ni de réglage. Le parent garde l'état (fermé pour la session) et fait les actions.
   */
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import X from "@lucide/svelte/icons/x";

  let {
    version,
    top = 0,
    height = $bindable(0),
    onwhatsnew,
    onopen,
    onclose,
  }: {
    /** Version disponible (`1.3.0`). */
    version: string;
    /** Décalage depuis le haut : la hauteur d'`OperationBanner` quand elle est affichée (elle reste au-dessus). */
    top?: number;
    /** Hauteur du bandeau : le parent en retire autant de celle des écrans (`--banner-h`). */
    height?: number;
    /** « What's new » : ouvre `ChangelogDialog`. */
    onwhatsnew: () => void;
    onopen: () => void;
    onclose: () => void;
  } = $props();

  /** Garde `height` à la hauteur du bandeau ; sans `ResizeObserver` (tests), une lecture. */
  function measure(element: HTMLElement) {
    height = element.clientHeight;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => (height = element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }
</script>

<div class="top" style:top="{top}px" {@attach measure}>
  <div class="banner" role="region" aria-label="Update available">
    <span class="text">Octogit {version} is available.</span>
    <span class="grow"></span>
    <button type="button" onclick={onwhatsnew}>
      <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" />What's new
    </button>
    <button type="button" onclick={onopen}>
      <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />Open release page
    </button>
    <button type="button" class="close" aria-label="Dismiss" onclick={onclose}>
      <X size={16} strokeWidth={1.8} aria-hidden="true" />
    </button>
  </div>
</div>

<style>
  /* Fixé sous `OperationBanner` (qui reste au-dessus), au-dessus des écrans, sous les dialogues. */
  .top {
    position: fixed;
    left: 0;
    right: 0;
    z-index: 49;
  }

  .banner {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    padding: 0 12px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    white-space: nowrap;
  }

  .text {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .grow {
    flex: 1;
  }

  button {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  button.close {
    padding: 3px 6px;
    border-color: transparent;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
