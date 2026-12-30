<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import Cherry from "@lucide/svelte/icons/cherry";
  import GitBranchPlus from "@lucide/svelte/icons/git-branch-plus";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import Wrench from "@lucide/svelte/icons/wrench";
  import { commandKey, submitLabel } from "../modifier";
  import type { CommitDetailView, MismatchView, RefView } from "../bindings";
  import { DESCRIPTION_MAX_HEIGHT, fitDescription } from "../descriptionBox";
  import { splitGitError } from "../gitError";
  import { emit } from "../toasts.svelte";
  import FilePath from "./FilePath.svelte";
  import FileStatusIcon from "./FileStatusIcon.svelte";
  import ReasonTip from "./ReasonTip.svelte";
  import { formatAbsolute, formatRelative } from "../relativeTime";
  import { withEmoji } from "../gitmoji";

  let {
    detail,
    refs = [],
    oncheckout,
    oncreatebranch,
    oncherrypick,
    onrevert,
    onopenfile,
    openFile = null,
    editable = false,
    onamend,
    identity = null,
    blocked = null,
    noProfile = false,
    onfix,
    operationBlocked = false,
    noBranch = false,
  }: {
    /** HEAD détachée (aucune branche courante) : Cherry-pick et Revert désactivés avec « No current branch. ». */
    noBranch?: boolean;
    /** Un merge, un rebase, un cherry-pick ou un revert est en cours : Checkout et « Create branch here » désactivés avec la raison, Cherry-pick et Revert sans raison affichée. */
    operationBlocked?: boolean;
    /** Variante « dernier commit sur arbre propre » : Summary, Description et « Amend <sha> » (décidée par l'appelant à la sélection). */
    editable?: boolean;
    /** Amend du seul message ; rejette avec le message de Git si refusé. */
    onamend?: (summary: string, description: string) => Promise<void>;
    /** Identité effective conforme au profil rattaché ; `null` : la ligne n'est pas affichée. */
    identity?: { profile: string; email: string } | null;
    /** L'identité du `.git/config` local diffère du profil : raison et « Fix repository identity » sous Amend. */
    blocked?: Pick<MismatchView, "profileName" | "rows"> | null;
    /** Le dépôt n'a pas de profil rattaché : Amend est désactivé avec la raison « No profile ». */
    noProfile?: boolean;
    /** « Fix repository identity » ; rejette avec un message si l'écriture échoue. */
    onfix?: () => Promise<void>;
    /** Clic sur un fichier de la liste : rang (depuis 0) du fichier, pour ouvrir `DiffView`. */
    onopenfile?: (index: number) => void;
    /** Chemin du fichier affiché dans `DiffView`, marqué dans la liste, ou `null`. */
    openFile?: string | null;
    detail: CommitDetailView;
    /** Refs que désigne ce commit (lues avec le dépôt) : seules les branches comptent pour Checkout. */
    refs?: RefView[];
    /** Checkout d'une branche locale ou d'une `origin/…` (même geste que le double-clic sur sa ref). */
    oncheckout?: (name: string) => void;
    /** « Create branch here » : l'identifiant complet de ce commit. */
    oncreatebranch?: (commit: string) => void;
    /** Cherry-pick et Revert de ce commit sur la branche courante, sans dialogue : son identifiant complet. */
    oncherrypick?: (commit: string) => void;
    onrevert?: (commit: string) => void;
  } = $props();

  /** Branches locales du commit ; à défaut, ses `origin/…` : Checkout agit alors comme celui de l'`origin/…`. */
  const targets = $derived.by(() => {
    const own = refs.filter((r) => r.target === detail.id);
    const locals = own.filter((r) => r.kind === "branch").map((r) => r.name);
    return locals.length > 0 ? locals : own.filter((r) => r.kind === "remote").map((r) => r.name);
  });

  let choosing = $state(false);
  let checkoutButton: HTMLButtonElement | undefined = $state();
  let chooser: HTMLElement | undefined = $state();

  /** Raison de Checkout et « Create branch here » : infobulle sur bouton atténué (S-83). */
  const OPERATION_REASON = "Operation in progress.";
  /**
   * Cherry-pick et Revert : désactivés pendant une opération (sans raison affichée), sinon avec leur raison : HEAD
   * détachée, commit de merge. L'identité ne les désactive pas (S-91) : le parent refuse le geste par un `Toast`.
   */
  const pickReason = $derived(
    operationBlocked
      ? undefined
      : noBranch
        ? "No current branch."
        : detail.parents.length > 1
          ? "Merge commits cannot be cherry-picked or reverted."
          : undefined,
  );
  /** HEAD détachée et commit de merge : infobulle sur bouton atténué (S-85). */
  const pickTip = $derived(pickReason ?? null);
  const pickOff = $derived(operationBlocked || pickReason !== undefined);

  function checkout() {
    if (operationBlocked) return;
    if (targets.length === 1) oncheckout?.(targets[0]);
    else choosing = !choosing;
  }

  function choose(name: string) {
    choosing = false;
    if (!operationBlocked) oncheckout?.(name);
  }

  /** Une opération détectée pendant que le choix de la branche est ouvert le referme. */
  $effect(() => {
    if (operationBlocked) choosing = false;
  });

  function closeChooser(refocus: boolean) {
    choosing = false;
    if (refocus) checkoutButton?.focus();
  }

  function focusFirst(node: HTMLElement, first: boolean) {
    if (first) node.focus();
  }

  function onchooserkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeChooser(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...(chooser?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [])];
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(index + step + items.length) % items.length].focus();
    }
  }

  /** Un appui hors du menu de choix le ferme, sans checkout. */
  function onpointerdown(event: PointerEvent) {
    if (
      choosing &&
      !chooser?.contains(event.target as Node) &&
      !checkoutButton?.contains(event.target as Node)
    )
      closeChooser(false);
  }

  const isMerge = $derived(detail.parents.length > 1);
  const lines = $derived(withEmoji(detail.message).replace(/\n+$/, "").split("\n"));
  const title = $derived(lines[0] ?? "");
  const body = $derived(lines.slice(1).join("\n").replace(/^\n+/, ""));

  /** Message d'origine séparé comme `WorkingChanges` : première ligne, puis le corps sans lignes vides de tête. */
  const original = $derived.by(() => {
    const [first = "", ...rest] = detail.message.replace(/\r\n/g, "\n").split("\n");
    return { summary: first, description: rest.join("\n").replace(/^\n+/, "").trimEnd() };
  });
  /** Saisies ; `null` tant que le champ n'a pas été modifié (il montre alors le message d'origine). */
  let editedSummary: string | null = $state(null);
  /** Description lue : 8 lignes au plus, puis défilement interne (l'en-tête et les fichiers restent immobiles). */
  const bodyBox = `max-height: ${DESCRIPTION_MAX_HEIGHT}px; overflow-y: auto`;
  let editedDescription: string | null = $state(null);
  const summary = $derived(editedSummary ?? original.summary);
  const description = $derived(editedDescription ?? original.description);
  const changed = $derived(summary !== original.summary || description !== original.description);
  let busy = $state(false);
  let fixing = $state(false);

  /** Pourquoi Amend est désactivé (ligne de raison), ou `null`. Un message identique le désactive sans raison. */
  const reason = $derived(
    blocked
      ? `Identity does not match profile ${blocked.profileName}.`
      : noProfile
        ? "No profile"
        : summary.trim() === ""
          ? "Summary required"
          : null,
  );
  const disabled = $derived(reason !== null || !changed || busy);

  async function amend() {
    if (disabled || !onamend) return;
    busy = true;
    try {
      await onamend(summary, description);
    } catch {
      // Le refus est un `Toast` d'erreur émis par le parent ; les champs gardent le message saisi.
    } finally {
      busy = false;
    }
  }

  async function fix() {
    if (fixing || !onfix) return;
    fixing = true;
    try {
      await onfix();
    } catch (e) {
      // Refus ou échec de l'écriture : `Toast` d'erreur (« Details » seulement si Git a produit une sortie).
      const { message, details } = splitGitError(
        typeof e === "string" ? e : "The identity could not be fixed.",
      );
      emit({ variant: "error", text: message, details });
    } finally {
      fixing = false;
    }
  }

  function keydown(event: KeyboardEvent) {
    if (commandKey(event) && event.key === "Enter") {
      event.preventDefault();
      // Refus par l'identité : `Toast` d'erreur sans « Details », le message saisi reste.
      if (blocked || noProfile) {
        emit({ variant: "error", text: reason ?? "No profile" });
        return;
      }
      void amend();
    }
  }
</script>

<svelte:window {onpointerdown} />

<section class="detail" aria-label="Commit detail" data-variant={isMerge ? "merge" : "commit"}>
  <div class="top">
    <span class="sha">{detail.id}</span>
    <span class="signature" data-signed={detail.signed}>
      {detail.signed ? "Signed" : "Not signed"}
    </span>
    {#if isMerge}<span class="merge">Merge commit</span>{/if}
  </div>
  <div class="actions">
    {#if targets.length > 0}
      <div class="checkout">
        <ReasonTip reason={operationBlocked ? OPERATION_REASON : null}>
          {#snippet children(tip)}
            <button
              type="button"
              class="action"
              bind:this={checkoutButton}
              aria-disabled={operationBlocked ? "true" : undefined}
              aria-haspopup={targets.length > 1 ? "menu" : undefined}
              aria-expanded={targets.length > 1 ? choosing : undefined}
              {...tip}
              onclick={checkout}
            >
              <Check size={16} strokeWidth={1.8} aria-hidden="true" />Checkout
            </button>
          {/snippet}
        </ReasonTip>
        {#if choosing}
          <!-- svelte-ignore a11y_interactive_supports_focus -->
          <div
            class="chooser"
            role="menu"
            aria-label="Checkout"
            bind:this={chooser}
            onkeydown={onchooserkeydown}
          >
            {#each targets as name, i (name)}
              <button
                type="button"
                role="menuitem"
                class="choice"
                use:focusFirst={i === 0}
                onclick={() => choose(name)}
              >
                {name}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    <ReasonTip reason={operationBlocked ? OPERATION_REASON : null}>
      {#snippet children(tip)}
        <button
          type="button"
          class="action"
          data-create-branch
          aria-disabled={operationBlocked ? "true" : undefined}
          {...tip}
          onclick={() => !operationBlocked && oncreatebranch?.(detail.id)}
        >
          <GitBranchPlus size={16} strokeWidth={1.8} aria-hidden="true" />Create branch here
        </button>
      {/snippet}
    </ReasonTip>
    <ReasonTip reason={pickTip}>
      {#snippet children(tip)}
        <button
          type="button"
          class="action"
          disabled={pickOff && pickTip === null}
          aria-disabled={pickTip !== null ? "true" : undefined}
          {...tip}
          onclick={() => !pickOff && oncherrypick?.(detail.id)}
        >
          <Cherry size={16} strokeWidth={1.8} aria-hidden="true" />Cherry-pick
        </button>
      {/snippet}
    </ReasonTip>
    <ReasonTip reason={pickTip}>
      {#snippet children(tip)}
        <button
          type="button"
          class="action"
          disabled={pickOff && pickTip === null}
          aria-disabled={pickTip !== null ? "true" : undefined}
          {...tip}
          onclick={() => !pickOff && onrevert?.(detail.id)}
        >
          <Undo2 size={16} strokeWidth={1.8} aria-hidden="true" />Revert
        </button>
      {/snippet}
    </ReasonTip>
  </div>
  {#if editable}
    <div class="form">
      <label class="field">
        <span>Summary</span>
        <input
          type="text"
          value={summary}
          oninput={(e) => (editedSummary = e.currentTarget.value)}
          onkeydown={keydown}
        />
      </label>
      <label class="field">
        <span>Description</span>
        <textarea
          rows="2"
          use:fitDescription={description}
          value={description}
          oninput={(e) => (editedDescription = e.currentTarget.value)}
          onkeydown={keydown}></textarea>
      </label>
      <ReasonTip {reason}>
        {#snippet children(tip)}
          <button type="button" class="amend" aria-disabled={disabled} {...tip} onclick={amend}>
            <Pencil size={16} strokeWidth={1.8} aria-hidden="true" />
            Amend {detail.id.slice(0, 7)}
            <kbd aria-hidden="true">{submitLabel()}</kbd>
          </button>
        {/snippet}
      </ReasonTip>
      {#if blocked}
        <div class="blocked">
          <p><strong>{reason}</strong></p>
          <button type="button" class="fixlink" disabled={fixing} onclick={fix}>
            <Wrench size={16} strokeWidth={1.8} aria-hidden="true" />Fix repository identity
          </button>
        </div>
      {:else}
        {#if identity}
          <p class="identity">✓ Identity matches profile {identity.profile} · {identity.email}</p>
        {/if}
        <!-- « Summary required » : infobulle seule, sans ligne ; « No profile » garde sa ligne (S-90). -->
        {#if reason === "No profile"}<p class="reason">{reason}</p>{/if}
      {/if}
    </div>
  {:else}
    <h2>{title}</h2>
    {#if body}<p class="body" style={bodyBox}>{body}</p>{/if}
  {/if}
  <p class="meta">
    Author: {detail.author} · {detail.email}<br />
    Date:
    {#if detail.timestamp !== null}
      <time datetime={new Date(detail.timestamp * 1000).toISOString()}>
        {formatAbsolute(detail.timestamp)}
      </time>
      ({formatRelative(detail.timestamp)})
    {:else}
      unknown
    {/if}<br />
    {detail.parents.length > 1 ? "Parents" : "Parent"}:
    {#each detail.parents as parent, i (parent)}
      <span class="sha">{parent.slice(0, 7)}</span>{i < detail.parents.length - 1 ? " " : ""}
    {:else}
      none
    {/each}
  </p>
  <h3>
    {detail.files.length}
    {detail.files.length === 1 ? "file" : "files"} changed
    {#if isMerge}<span class="against">
        against first parent {detail.parents[0].slice(0, 7)}
      </span>{/if}
  </h3>
  <ul class="files">
    {#each detail.files as file, i (file.path)}
      <li>
        <button
          type="button"
          class="file"
          data-file={file.path}
          aria-current={openFile === file.path ? "true" : undefined}
          onclick={() => onopenfile?.(i)}
        >
          <FileStatusIcon status={file.status} />
          <FilePath path={file.path} />
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .detail {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    padding: 12px;
    overflow-y: auto;
    background: var(--surface-raised);
    border-left: 1px solid var(--border);
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: baseline;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .checkout {
    position: relative;
  }

  .action {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 2px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .action:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--selection);
  }

  .action:disabled,
  .action[aria-disabled="true"] {
    color: var(--muted);
    cursor: not-allowed;
  }

  .action:focus-visible,
  .choice:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .chooser {
    position: absolute;
    z-index: 5;
    top: calc(100% + 4px);
    left: 0;
    display: flex;
    flex-direction: column;
    min-width: 180px;
    padding: 4px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface-raised);
  }

  .choice {
    padding: 3px 8px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .choice:hover {
    background: var(--selection);
  }

  .sha {
    font-family: var(--font-mono);
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .signature,
  .merge {
    color: var(--muted);
    font-size: 12px;
  }

  .signature[data-signed="true"]::before {
    content: "✓ ";
  }

  .merge {
    padding: 0 7px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    color: var(--ink);
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  /* Exception à la règle globale (`app.css`) : le message affiché reste sélectionnable et copiable. */
  h2,
  .body {
    user-select: text;
    -webkit-user-select: text;
  }

  h2 {
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  h3 {
    color: var(--muted);
    font-size: 12px;
    font-weight: 400;
  }

  .against {
    margin-left: 6px;
  }

  .body {
    color: var(--muted);
    white-space: pre-wrap;
    line-height: 20px;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .field span {
    color: var(--muted);
    font-size: 12px;
  }

  .field input,
  .field textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 5px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    line-height: 20px;
    resize: none;
  }

  .field input:focus-visible,
  .field textarea:focus-visible,
  .amend:focus-visible,
  .fixlink:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .amend {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 10px;
    border: 1px solid var(--brand);
    border-radius: 5px;
    background: var(--brand);
    color: var(--on-brand);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .amend[aria-disabled="true"] {
    border-color: var(--border);
    background: transparent;
    color: var(--muted);
    cursor: default;
  }

  kbd {
    margin-left: 6px;
    font: inherit;
    font-size: 12px;
    opacity: 0.85;
  }

  .identity {
    color: var(--success);
    font-size: 12px;
  }

  .reason {
    color: var(--muted);
    font-size: 12px;
  }

  .blocked {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border: 1px solid var(--warning);
    border-radius: 5px;
    background: var(--surface);
    font-size: 12px;
  }

  .fixlink {
    align-self: flex-start;
    padding: 2px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .fixlink:disabled {
    color: var(--muted);
    cursor: default;
  }

  .meta {
    font-size: 12px;
    line-height: 1.6;
  }

  .files {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .file {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    padding: 2px 4px;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .file:hover,
  .file[aria-current="true"] {
    background: var(--selection);
  }

  /* Fichier ouvert dans `DiffView` : un trait à gauche, pas seulement le fond. */
  .file[aria-current="true"] {
    box-shadow: inset 3px 0 0 var(--focus);
  }

  .file:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }
</style>
