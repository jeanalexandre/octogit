<script lang="ts">
  import { getVersion } from "@tauri-apps/api/app";
  import { onMount } from "svelte";
  import X from "@lucide/svelte/icons/x";
  import { restoreFocus } from "../restoreFocus";
  import icon from "../../../src-tauri/icons/icon.png";

  /**
   * « About Octogit » : icône, nom et version installée (lue par `getVersion`). Close (Échap) ferme.
   * Un seul bouton : il garde le focus.
   */
  let {
    onclose,
  }: {
    /** Close ou Échap. */
    onclose: () => void;
  } = $props();

  let version = $state("");

  onMount(() => {
    void getVersion().then(
      (v) => (version = v),
      () => undefined,
    );
  });

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onclose();
    } else if (event.key === "Tab") {
      // Un seul bouton : le focus y reste.
      event.preventDefault();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="backdrop" use:restoreFocus>
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="about-title">
    <img src={icon} alt="Octogit icon" width="64" height="64" />
    <h2 id="about-title">Octogit</h2>
    <p class="version">{version}</p>
    <div class="choices">
      <button type="button" use:focusOnMount onclick={onclose}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" />Close
      </button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    /* Au-dessus du graphe, des menus et de DiffView. */
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface);
    background: color-mix(in srgb, var(--surface) 70%, transparent);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: min(320px, calc(100vw - 32px));
    box-sizing: border-box;
    padding: 16px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
  }

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  .version {
    margin: 0;
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .choices {
    display: flex;
    justify-content: center;
    margin-top: 4px;
  }

  button {
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
</style>
