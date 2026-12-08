<script lang="ts">
  import { onMount, tick } from "svelte";
  import Toast from "./Toast.svelte";
  import { DISMISS_ALL_FROM, dismiss, dismissAll, isTransient, toastState } from "../toasts.svelte";

  /**
   * Couche des `Toast`, posée une fois à la racine de l'application, au-dessus du contenu et des dialogues : coin bas
   * gauche, 360 px, le plus récent en bas. Elle n'intercepte que les clics sur la surface des `Toast`. Les deux zones
   * `aria-live` sont présentes dès le montage, avant le premier message.
   */
  let layer: HTMLElement | undefined = $state();
  /** Élément qui avait le focus avant que j'entre dans les `Toast` : le focus y revient à une fermeture au clavier. */
  let before: HTMLElement | null = null;

  const errors = $derived(toastState.items.filter((t) => !isTransient(t.variant)));
  const simples = $derived(toastState.items.filter((t) => isTransient(t.variant)));

  onMount(() => {
    // Fenêtre inactive au montage : la durée d'un `Toast` de succès ou neutre ne commence qu'au retour dans la fenêtre.
    toastState.windowActive = document.hasFocus();
    const active = () => (toastState.windowActive = true);
    const inactive = () => (toastState.windowActive = false);
    window.addEventListener("focus", active);
    window.addEventListener("blur", inactive);
    return () => {
      window.removeEventListener("focus", active);
      window.removeEventListener("blur", inactive);
    };
  });

  const hasFocus = () => layer !== undefined && layer.contains(document.activeElement);

  /** Ferme après un geste : si le focus était dans les `Toast`, il retourne à l'élément d'avant. */
  async function closing(close: () => void) {
    const focusWasInside = hasFocus();
    close();
    if (!focusWasInside) return;
    await tick();
    if (!hasFocus() && before?.isConnected) before.focus();
  }

  function onfocusin(event: FocusEvent) {
    const from = event.relatedTarget;
    if (from instanceof HTMLElement && !layer?.contains(from)) before = from;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !(event.target instanceof Element)) return;
    const toast = event.target.closest<HTMLElement>("[data-toast-id]");
    if (toast === null) return;
    event.stopPropagation();
    void closing(() => dismiss(Number(toast.dataset.toastId)));
  }
</script>

<!-- Zones `aria-live` : présentes avant le premier message ; le texte d'un nouveau `Toast` y est ajouté, donc annoncé une fois. -->
<div class="sr-only" aria-live="polite" aria-atomic="false" data-toast-live="polite">
  {#each simples as toast (toast.id)}<p>{toast.text}</p>{/each}
</div>
<div class="sr-only" aria-live="assertive" aria-atomic="false" data-toast-live="assertive">
  {#each errors as toast (toast.id)}<p>{toast.text}</p>{/each}
</div>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<ul class="layer" aria-label="Notifications" bind:this={layer} {onfocusin} {onkeydown}>
  {#if errors.length >= DISMISS_ALL_FROM}
    <li class="dismiss-all">
      <button type="button" onclick={() => closing(dismissAll)}>Dismiss all</button>
    </li>
  {/if}
  {#each toastState.items as toast (toast.id)}
    <Toast {toast} ondismiss={(id) => closing(() => dismiss(id))} />
  {/each}
</ul>

<style>
  .layer {
    position: fixed;
    z-index: 200;
    left: 12px;
    bottom: 12px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 360px;
    margin: 0;
    padding: 0;
    list-style: none;
    pointer-events: none;
  }

  .dismiss-all {
    align-self: flex-start;
    list-style: none;
    pointer-events: auto;
  }

  .dismiss-all button {
    padding: 1px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .dismiss-all button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
