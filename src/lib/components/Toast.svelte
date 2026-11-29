<script lang="ts">
  import X from "@lucide/svelte/icons/x";
  import { TOAST_DURATION_MS, toastState, type ToastItem } from "../toasts.svelte";

  /**
   * Un `Toast` de la pile : message (à la ligne, jamais tronqué), « Details » si Git a produit une sortie, pastille
   * « ×n », bouton de fermeture. Un `Toast` simple disparaît seul (`TOAST_DURATION_MS`), sauf survol, focus ou fenêtre
   * inactive ; la durée repart entière à la reprise. Un `Toast` d'erreur ne disparaît que par un geste.
   */
  let { toast, ondismiss }: { toast: ToastItem; ondismiss: (id: number) => void } = $props();

  const id = $props.id();
  let open = $state(false);
  let hovered = $state(false);
  let focused = $state(false);

  $effect(() => {
    if (toast.variant !== "simple") return;
    // `stamp` : une émission identique fusionnée relance la durée.
    void toast.stamp;
    if (hovered || focused || !toastState.windowActive) return;
    const timer = setTimeout(() => ondismiss(toast.id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  });
</script>

<li
  class="toast"
  class:error={toast.variant === "error"}
  data-toast-id={toast.id}
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
  onfocusin={() => (focused = true)}
  onfocusout={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focused = false;
  }}
>
  <span class="message">
    {toast.text}
    {#if toast.details !== undefined}
      <button
        type="button"
        class="link"
        aria-expanded={open}
        aria-controls={`${id}-output`}
        onclick={() => (open = !open)}>Details</button
      >
    {/if}
  </span>
  {#if toast.count > 1}
    <span class="count">×{toast.count}</span>
  {/if}
  <button
    type="button"
    class="close"
    aria-label="Close notification"
    onclick={() => ondismiss(toast.id)}
  >
    <X size={12} strokeWidth={1.8} aria-hidden="true" />
  </button>
  {#if open && toast.details !== undefined}
    <pre id={`${id}-output`} class="output">{toast.details}</pre>
  {/if}
</li>

<style>
  .toast {
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--surface-raised);
    color: var(--ink);
    box-shadow: 0 4px 14px color-mix(in srgb, var(--surface) 60%, transparent);
    font-size: 12px;
    line-height: 1.4;
    list-style: none;
    pointer-events: auto;
  }

  .toast.error {
    border-left: 4px solid var(--danger);
  }

  .message {
    flex: 1 1 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .link {
    padding: 0;
    border: none;
    background: none;
    color: var(--link);
    font: inherit;
    text-decoration: underline;
    white-space: nowrap;
    cursor: pointer;
  }

  .count {
    flex: none;
    padding: 0 6px;
    border: 1px solid var(--border-strong);
    border-radius: 9px;
    color: var(--muted);
    font-size: 12px;
  }

  .close {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }

  .link:focus-visible,
  .close:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .output {
    flex: 0 0 100%;
    box-sizing: border-box;
    margin: 0;
    padding: 6px 8px;
    max-height: 240px;
    overflow: auto;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface);
    color: var(--ink);
    font-family: ui-monospace, "SF Mono", monospace;
    font-size: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
