<script lang="ts">
  import Bug from "@lucide/svelte/icons/bug";
  import ClipboardCopy from "@lucide/svelte/icons/clipboard-copy";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import X from "@lucide/svelte/icons/x";
  import { untrack } from "svelte";
  import { restoreFocus } from "../restoreFocus";
  import { bugReportAddress, bugReportReason, type BugDraft } from "../bugReport";
  import ReasonTip from "./ReasonTip.svelte";

  /**
   * « Report a bug » (J-22) : titre et trois textes obligatoires, version installée et système en lecture seule,
   * avertissement (issue publique, compte GitHub). « Continue on GitHub » rend l'adresse de la page de nouvelle issue
   * pré-remplie ; désactivé, une seule raison en infobulle. Échec de l'ouverture : message brut et Copy (l'adresse).
   * Échap et Cancel ferment. Les textes vivent dans `draft`, tenu par l'appelant (mémoire seulement).
   */
  let {
    draft = $bindable(),
    version,
    system,
    error = null,
    oncontinue,
    oncopy,
    oncancel,
  }: {
    /** Textes saisis ; écrits ici à chaque frappe. */
    draft: BugDraft;
    /** Version installée, la même que dans `AboutDialog`. */
    version: string;
    /** Système et sa version (« macOS 15.2 »). */
    system: string;
    /** Message brut du système quand l'ouverture de la page a échoué ; `null` sinon. */
    error?: string | null;
    /** « Continue on GitHub » : l'adresse à ouvrir dans le navigateur par défaut. */
    oncontinue: (address: string) => void;
    /** Copy (après un échec) : l'adresse à copier. */
    oncopy: (address: string) => void;
    /** Cancel ou Échap : ferme sans rien ouvrir. */
    oncancel: () => void;
  } = $props();

  let dialog: HTMLElement | undefined = $state();
  // Copie locale, lue une fois à l'ouverture ; chaque frappe est recopiée dans `draft`, que l'appelant garde.
  const fields: BugDraft = $state({ ...untrack(() => draft) });
  $effect(() => {
    const copy = { ...fields };
    untrack(() => Object.assign(draft, copy));
  });
  const address = $derived(bugReportAddress(fields, version, system));
  const reason = $derived(bugReportReason(fields, version, system));

  function submit() {
    if (reason === null) oncontinue(address);
  }

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      oncancel();
    } else if (event.key === "Tab") {
      // `aria-disabled` n'ôte pas le focus : Continue on GitHub atténué reste atteignable au clavier.
      const focusable = [
        ...(dialog?.querySelectorAll<HTMLElement>("button, input:not([readonly]), textarea") ?? []),
      ];
      if (focusable.length === 0) return;
      event.preventDefault();
      const index = focusable.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      const next = index === -1 ? (step === 1 ? 0 : focusable.length - 1) : index + step;
      focusable[(next + focusable.length) % focusable.length].focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="backdrop" use:restoreFocus>
  <div
    class="dialog"
    bind:this={dialog}
    role="dialog"
    aria-modal="true"
    aria-labelledby="report-bug-title"
  >
    <h2 id="report-bug-title">
      <Bug size={16} strokeWidth={1.8} aria-hidden="true" /> Report a bug
    </h2>

    <p class="muted">
      The issue will be public on GitHub, and sending it needs a GitHub account. Do not include
      client names, email addresses or file paths.
    </p>

    <label class="field">
      Title
      <input
        type="text"
        required
        bind:value={fields.title}
        spellcheck="true"
        autocomplete="off"
        use:focusOnMount
      />
    </label>
    <label class="field">
      Steps to reproduce
      <textarea required rows="3" bind:value={fields.steps}></textarea>
    </label>
    <label class="field">
      What happened
      <textarea required rows="3" bind:value={fields.actual}></textarea>
    </label>
    <label class="field">
      What was expected
      <textarea required rows="3" bind:value={fields.expected}></textarea>
    </label>

    <div class="facts">
      <label class="field">
        Version
        <input type="text" readonly value={version} tabindex="-1" />
      </label>
      <label class="field">
        System
        <input type="text" readonly value={system} tabindex="-1" />
      </label>
    </div>

    {#if error !== null}
      <p class="error" role="alert">
        The page could not be opened: <span class="output">{error}</span>
      </p>
    {/if}

    <div class="choices">
      {#if error !== null}
        <button type="button" onclick={() => oncopy(address)}>
          <ClipboardCopy size={16} strokeWidth={1.8} aria-hidden="true" /> Copy
        </button>
      {/if}
      <button type="button" onclick={oncancel}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" /> Cancel
      </button>
      <ReasonTip {reason}>
        {#snippet children(tip)}
          <button
            type="button"
            class="primary"
            aria-disabled={reason === null ? undefined : "true"}
            {...tip}
            onclick={submit}
          >
            <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" /> Continue on GitHub
          </button>
        {/snippet}
      </ReasonTip>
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
    gap: 12px;
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    overflow-y: auto;
    box-sizing: border-box;
    padding: 16px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  p {
    margin: 0;
  }

  .muted {
    color: var(--muted);
  }

  .field {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: 4px;
    font-weight: 600;
  }

  .facts {
    display: flex;
    gap: 12px;
  }

  input,
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-weight: 400;
  }

  textarea {
    resize: vertical;
  }

  input[readonly] {
    border-color: var(--border);
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  input:focus-visible,
  textarea:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .error {
    padding: 8px 12px;
    border: 1px solid var(--danger);
    border-radius: 7px;
    color: var(--danger);
  }

  .output {
    font-family: var(--font-mono);
    font-size: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .choices {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  button.primary {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-weight: 600;
  }

  button[aria-disabled="true"] {
    border-color: var(--border);
    background: var(--surface-raised);
    color: var(--muted);
    cursor: default;
  }
</style>
