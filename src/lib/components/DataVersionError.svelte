<script lang="ts">
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import LogOut from "@lucide/svelte/icons/log-out";
  import { commands, type DataVersionErrorView } from "../bindings";

  /**
   * `DataVersionError` : écran plein, seul, quand les données ont été écrites par une version plus récente
   * (rien n'est écrit, ni `Welcome` ni `History`). Montre la version installée, le format des données et celui
   * que la version installée sait lire ; `Open release page` et Quit. Tout au clavier, Tab reste sur l'écran.
   */
  let {
    error,
  }: {
    error: DataVersionErrorView;
  } = $props();

  const RELEASE_PAGE = "https://github.com/jeanalexandre/octogit/releases/latest";

  let refusal: string | null = $state(null);
  let openButton: HTMLButtonElement | undefined = $state();
  let quitButton: HTMLButtonElement | undefined = $state();

  $effect(() => {
    openButton?.focus();
  });

  async function openReleasePage() {
    const result = await commands.openReleasePage(RELEASE_PAGE);
    refusal = result.status === "ok" ? null : result.error;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Tab") return;
    // Deux boutons : Tab et Maj+Tab passent de l'un à l'autre, le focus ne sort pas de l'écran.
    event.preventDefault();
    (document.activeElement === openButton ? quitButton : openButton)?.focus();
  }
</script>

<svelte:window {onkeydown} />

<main class="screen">
  <section class="panel">
    <h1>Data written by a newer version.</h1>
    <dl>
      <dt>Installed version</dt>
      <dd>{error.installedVersion}</dd>
      <dt>Data format</dt>
      <dd>{error.dataFormat}</dd>
      <dt>Format this version reads</dt>
      <dd>{error.knownFormat}</dd>
    </dl>
    {#if refusal !== null}
      <p class="refusal" role="alert">{refusal}</p>
    {/if}
    <div class="choices">
      <button type="button" bind:this={openButton} onclick={openReleasePage}>
        <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />Open release page
      </button>
      <button type="button" bind:this={quitButton} onclick={() => void commands.quitApp()}>
        <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />Quit
      </button>
    </div>
  </section>
</main>

<style>
  .screen {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(420px, calc(100vw - 32px));
    box-sizing: border-box;
    padding: 16px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
  }

  h1 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 12px;
    margin: 0;
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .refusal {
    margin: 0;
    color: var(--danger);
  }

  .choices {
    display: flex;
    gap: 8px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
