<script lang="ts">
  import { getVersion } from "@tauri-apps/api/app";
  import { onMount } from "svelte";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import X from "@lucide/svelte/icons/x";
  import { restoreFocus } from "../restoreFocus";
  import icon from "../../../src-tauri/icons/icon.png";

  /**
   * « About Octogit » : icône, nom et version installée (lue par `getVersion`), « Check for updates » et son
   * résultat, Close (Échap). Le résultat vit ici : le dialogue rouvert n'en montre aucun. Le parent vérifie, tient la
   * release trouvée et ouvre `ChangelogDialog` par-dessus.
   */
  let {
    available,
    covered = false,
    oncheck,
    onwhatsnew,
    onopen,
    onclose,
  }: {
    /** Version trouvée par la dernière vérification (`1.3.0`) ; lue seulement après un résultat « available ». */
    available: string | null;
    /** `ChangelogDialog` est ouvert par-dessus : clavier et focus lui reviennent. */
    covered?: boolean;
    /** « Check for updates » : une vérification maintenant ; ne rejette jamais. */
    oncheck: () => Promise<"available" | "upToDate" | "failed">;
    /** « What's new » : ouvre `ChangelogDialog`. */
    onwhatsnew: () => void;
    /** « Open release page ». */
    onopen: () => void;
    /** Close ou Échap. */
    onclose: () => void;
  } = $props();

  let version = $state("");
  let check = $state<"idle" | "checking" | "available" | "upToDate" | "failed">("idle");
  const result = $derived(
    check === "available"
      ? `Octogit ${available} is available.`
      : check === "upToDate"
        ? "Octogit is up to date."
        : check === "failed"
          ? "Could not check for updates."
          : "",
  );

  let dialog: HTMLElement | undefined = $state();
  let whatsNew: HTMLElement | undefined = $state();
  let close: HTMLElement | undefined = $state();

  onMount(() => {
    void getVersion().then(
      (v) => (version = v),
      () => undefined,
    );
    close?.focus();
  });

  // `ChangelogDialog` fermé : le focus revient ici (`restoreFocus` ne rend le focus qu'à un élément hors dialogue).
  $effect(() => {
    if (covered) return () => (whatsNew ?? close)?.focus();
  });

  async function checkNow() {
    if (check === "checking") return;
    check = "checking";
    check = await oncheck();
  }

  function onkeydown(event: KeyboardEvent) {
    if (covered) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onclose();
    } else if (event.key === "Tab") {
      // `aria-disabled` n'ôte pas le focus : « Checking… » reste atteignable au clavier.
      const stops = [...(dialog?.querySelectorAll<HTMLElement>("button") ?? [])];
      if (stops.length === 0) return;
      event.preventDefault();
      const index = stops.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      const next = index === -1 ? (step === 1 ? 0 : stops.length - 1) : index + step;
      stops[(next + stops.length) % stops.length].focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="backdrop" inert={covered} use:restoreFocus>
  <div
    class="dialog"
    bind:this={dialog}
    role="dialog"
    aria-modal="true"
    aria-labelledby="about-title"
  >
    <img src={icon} alt="Octogit icon" width="64" height="64" />
    <h2 id="about-title">Octogit</h2>
    <p class="version">{version}</p>
    <!-- Présente avant le premier résultat : son texte est annoncé quand il arrive. -->
    <p class="result" role="status">{result}</p>
    {#if check === "available"}
      <div class="choices">
        <button type="button" bind:this={whatsNew} onclick={onwhatsnew}>
          <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" />What's new
        </button>
        <button type="button" onclick={onopen}>
          <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />Open release page
        </button>
      </div>
    {/if}
    <div class="choices">
      <button
        type="button"
        aria-disabled={check === "checking"}
        aria-busy={check === "checking"}
        onclick={checkNow}
      >
        <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />{check === "checking"
          ? "Checking…"
          : "Check for updates"}
      </button>
      <button type="button" bind:this={close} onclick={onclose}>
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

  .result {
    margin: 0;
  }

  .choices {
    display: flex;
    justify-content: center;
    gap: 8px;
    margin-top: 4px;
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

  button[aria-disabled="true"] {
    border-color: var(--border);
    color: var(--muted);
    cursor: default;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
</style>
