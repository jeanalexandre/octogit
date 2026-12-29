<script lang="ts">
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import X from "@lucide/svelte/icons/x";
  import { untrack } from "svelte";
  import type { DeleteWorktreePlanView } from "../bindings";
  import { restoreFocus } from "../restoreFocus";

  /**
   * Confirmation de « Delete worktree » : le dossier, ce qui sera perdu, et la case qui supprime aussi la branche. Cancel
   * (Échap) ne change rien. Le parent garde l'état et fait l'action.
   */
  let {
    plan,
    busy = false,
    ondelete,
    oncancel,
  }: {
    /** Ce que la suppression fera perdre, lu avant d'ouvrir la confirmation. */
    plan: DeleteWorktreePlanView;
    /** La suppression est en cours : ni relançable, ni annulable. */
    busy?: boolean;
    /** « Delete worktree » : `withBranch`, l'état de la case (faux sans case). */
    ondelete: (withBranch: boolean) => void;
    /** Cancel ou Échap : ferme sans rien changer. */
    oncancel: () => void;
  } = $props();

  let dialog: HTMLElement | undefined = $state();
  let checked = $state(untrack(() => plan.deleteBranch));
  /** Branche proposée ; `null` : HEAD détachée, pas de case. */
  const branch = $derived(plan.branch ?? null);
  const withBranch = $derived(branch !== null && checked);

  /** Ce qu'un lecteur d'écran annonce à l'ouverture, après le titre : les textes affichés, pertes comprises. */
  const description = $derived(
    [
      "delete-worktree-path",
      "delete-worktree-folder",
      plan.uncommitted > 0 && "delete-worktree-uncommitted",
      withBranch && plan.unmerged > 0 && "delete-worktree-unmerged",
    ]
      .filter(Boolean)
      .join(" "),
  );

  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function cancel() {
    if (!busy) oncancel();
  }

  function confirm() {
    if (!busy) ondelete(withBranch);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    } else if (event.key === "Tab") {
      const controls = [
        ...(dialog?.querySelectorAll<HTMLElement>("input:not(:disabled), button:not(:disabled)") ??
          []),
      ];
      if (controls.length === 0) return;
      event.preventDefault();
      const index = controls.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      const next = index === -1 ? (step === 1 ? 0 : controls.length - 1) : index + step;
      controls[(next + controls.length) % controls.length].focus();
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
    aria-labelledby="delete-worktree-title"
    aria-describedby={description}
  >
    <h2 id="delete-worktree-title">Delete worktree {plan.name}?</h2>
    <p id="delete-worktree-path" class="muted">{plan.path}</p>
    <p id="delete-worktree-folder">
      {plan.missing
        ? "Folder not found. Only its entry will be removed."
        : "The folder and its ignored files will be deleted. This cannot be undone."}
    </p>
    {#if plan.uncommitted > 0}
      <p id="delete-worktree-uncommitted" class="warning">
        {count(plan.uncommitted, "uncommitted file")} will be lost.
      </p>
    {/if}
    {#if branch !== null}
      <label>
        <input type="checkbox" bind:checked disabled={busy} />
        Also delete branch {branch}
      </label>
      {#if withBranch && plan.unmerged > 0}
        <p id="delete-worktree-unmerged" class="warning">
          {branch} has {count(plan.unmerged, "commit")} not merged anywhere.
        </p>
      {/if}
    {/if}
    <div class="choices">
      <button type="button" use:focusOnMount aria-disabled={busy} onclick={cancel}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" />Cancel
      </button>
      <button type="button" class="danger" aria-disabled={busy} aria-busy={busy} onclick={confirm}>
        <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />{busy
          ? "Deleting…"
          : "Delete worktree"}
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
    gap: 12px;
    width: min(480px, calc(100vw - 32px));
    box-sizing: border-box;
    padding: 16px;
    border: 2px dashed var(--danger);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
  }

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--muted);
  }

  .warning {
    color: var(--danger);
    font-weight: 600;
  }

  label {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    overflow-wrap: anywhere;
  }

  input {
    flex: none;
    accent-color: var(--brand);
  }

  input:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .choices {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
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
    outline-offset: 2px;
  }

  button.danger {
    border-color: var(--danger);
    background: var(--danger);
    color: var(--on-label);
    font-weight: 600;
  }

  button[aria-disabled="true"] {
    border-color: var(--border);
    background: var(--surface-raised);
    color: var(--muted);
    cursor: default;
  }
</style>
