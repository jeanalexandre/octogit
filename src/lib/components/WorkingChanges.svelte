<script lang="ts">
  import GitCommitHorizontal from "@lucide/svelte/icons/git-commit-horizontal";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Wrench from "@lucide/svelte/icons/wrench";
  import { fitDescription } from "../descriptionBox";
  import { isMenuKey, menuEventAt } from "../menuKey";
  import { commandKey, submitLabel } from "../modifier";
  import type { FileChangeView, MismatchView, WorkingTreeView } from "../bindings";
  import { splitGitError } from "../gitError";
  import { emit } from "../toasts.svelte";
  import FileStatusIcon from "./FileStatusIcon.svelte";
  import ReasonTip from "./ReasonTip.svelte";

  let {
    tree,
    branch = null,
    onstageall,
    onunstageall,
    oncommit,
    onloadlast,
    canAmend = false,
    identity = null,
    blocked = null,
    noProfile = false,
    merging = false,
    operationBlocked = false,
    ondiscardall,
    onfix,
    onopenfile,
    openFile = null,
    onfilecontextmenu,
  }: {
    /** Une opération est en cours (merge, rebase, cherry-pick, revert, conflit de Pop ou d'Apply) : « Discard all » est atténué. */
    operationBlocked?: boolean;
    /** Clic sur « Discard all » (actif) : le parent ouvre `DiscardDialog`. */
    ondiscardall?: () => void;
    /** Clic sur un fichier d'un groupe : ouvre `DiffView` (mode travail ou indexé) à son rang dans le groupe. */
    onopenfile?: (group: "unstaged" | "staged", index: number) => void;
    /** Fichier affiché dans `DiffView`, marqué dans son groupe, ou `null`. */
    openFile?: { group: "unstaged" | "staged"; path: string } | null;
    /** Clic droit, touche menu ou Maj+F10 sur un fichier de l'un des deux groupes : son menu (Discard this file). */
    onfilecontextmenu?: (
      group: "unstaged" | "staged",
      file: FileChangeView,
      event: MouseEvent,
    ) => void;
    /** Un merge est en cours : Commit et Amend sont désactivés (« Merge in progress »), seul Continue le termine. */
    merging?: boolean;
    /** Le dépôt n'a pas de profil rattaché : Commit est désactivé avec la raison « No profile ». */
    noProfile?: boolean;
    /** L'identité du `.git/config` local diffère du profil : l'état bloqué remplace la ligne d'identité. */
    blocked?: Pick<MismatchView, "profileName" | "rows"> | null;
    /** « Fix repository identity » : écrit les valeurs du profil ; rejette avec un message si l'écriture échoue. */
    onfix?: () => Promise<void>;
    tree: WorkingTreeView;
    /** Branche courante : nomme le bouton Commit. */
    branch?: string | null;
    onstageall: () => void;
    onunstageall: () => void;
    /** Commit (ou amend) des fichiers indexés ; rejette avec le message de Git si le commit est refusé. */
    oncommit: (summary: string, description: string, amend: boolean) => Promise<void>;
    /** Message complet du dernier commit (Amend last commit). */
    onloadlast: () => Promise<string>;
    /** Il y a un commit à amender. */
    canAmend?: boolean;
    /** Identité effective conforme au profil rattaché ; `null` : la ligne n'est pas affichée. */
    identity?: { profile: string; email: string } | null;
  } = $props();

  /** Fichiers en conflit après un Pop ou un Apply (le stash est resté dans la liste). */
  const conflicts = $derived(tree.unstaged.filter((f) => f.status === "conflicted").length);
  /** Fichiers modifiés, un fichier présent des deux côtés compté une fois (comme la ligne WIP). */
  const count = $derived(new Set([...tree.unstaged, ...tree.staged].map((f) => f.path)).size);
  const clean = $derived(count === 0);
  /** Pourquoi « Discard all » est atténué : l'opération en cours passe avant l'arbre propre. Jamais l'identité (CA-41). */
  const discardOff = $derived(
    operationBlocked ? "Operation in progress." : clean ? "Nothing to discard." : null,
  );

  let summary = $state("");
  let description = $state("");
  let amend = $state(false);
  let busy = $state(false);
  let failure: string | null = $state(null);
  /** Brouillon saisi avant de cocher Amend, rendu à l'identique quand on décoche. */
  let draft: { summary: string; description: string } | null = null;
  /** Invalide la lecture du dernier message si Amend change entre-temps. */
  let amendToken = 0;

  /** Pourquoi Commit est désactivé, ou `null`. Rien n'est jamais indexé automatiquement. */
  const identityReason = $derived(
    blocked ? `Identity does not match profile ${blocked.profileName}.` : null,
  );
  const reason = $derived(
    merging
      ? "Merge in progress"
      : identityReason
        ? identityReason
        : noProfile
          ? "No profile"
          : tree.staged.length === 0
            ? "No staged changes"
            : summary.trim() === ""
              ? "Summary required"
              : null,
  );
  const differing = $derived(blocked?.rows.filter((row) => row.differs) ?? []);
  let fixing = $state(false);

  async function fix() {
    if (fixing || !onfix) return;
    fixing = true;
    failure = null;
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

  /** Sépare le message d'un commit : première ligne, puis le corps sans ses lignes vides de tête. */
  function split(message: string) {
    const [first = "", ...rest] = message.replace(/\r\n/g, "\n").split("\n");
    return { summary: first, description: rest.join("\n").replace(/^\n+/, "").trimEnd() };
  }

  async function toggleAmend() {
    const token = ++amendToken;
    if (amend) {
      draft = { summary, description };
      try {
        const last = split(await onloadlast());
        if (token !== amendToken) return;
        summary = last.summary;
        description = last.description;
      } catch {
        if (token !== amendToken) return;
        amend = false;
        draft = null;
        failure = "Could not read the last commit message.";
      }
    } else if (draft) {
      summary = draft.summary;
      description = draft.description;
      draft = null;
    }
  }

  async function commit() {
    if (reason !== null || busy) return;
    busy = true;
    failure = null;
    try {
      await oncommit(summary, description, amend);
      summary = "";
      description = "";
      amend = false;
      draft = null;
      amendToken++;
    } catch {
      // Le refus est un `Toast` d'erreur émis par le parent ; les champs gardent le message saisi.
    } finally {
      busy = false;
    }
  }

  function keydown(event: KeyboardEvent) {
    if (commandKey(event) && event.key === "Enter") {
      event.preventDefault();
      // Refus par l'identité : `Toast` d'erreur sans « Details », le message saisi reste. Les autres raisons restent muettes.
      if (reason !== null && (reason === identityReason || reason === "No profile")) {
        emit({ variant: "error", text: reason });
        return;
      }
      void commit();
    }
  }
</script>

<section class="changes" aria-label="Working changes">
  <div class="title">
    <h2>Working changes{clean ? "" : ` · ${count} ${count === 1 ? "file" : "files"}`}</h2>
    <ReasonTip reason={discardOff ?? "Discard all changes"} placement="below" align="end">
      {#snippet children(tip)}
        <button
          type="button"
          class="discard-all"
          aria-label="Discard all changes"
          aria-disabled={discardOff !== null}
          {...tip}
          onclick={() => {
            if (discardOff === null) ondiscardall?.();
          }}
        >
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      {/snippet}
    </ReasonTip>
  </div>
  {#if clean}
    <p class="clean">Working tree clean.</p>
  {:else}
    {#if conflicts > 0}
      <p class="conflicts" role="status">
        {conflicts}
        {conflicts === 1 ? "file" : "files"} in conflict
      </p>
    {/if}
    {@render group("Unstaged", tree.unstaged, "Stage all", onstageall)}
    {@render group("Staged", tree.staged, "Unstage all", onunstageall)}
  {/if}
  <div class="form">
    <label class="field">
      <span>Summary</span>
      <input type="text" bind:value={summary} onkeydown={keydown} />
    </label>
    <label class="field">
      <span>Description</span>
      <textarea
        rows="2"
        use:fitDescription={description}
        bind:value={description}
        onkeydown={keydown}></textarea>
    </label>
    <label class="check" class:off={merging || !canAmend}>
      <ReasonTip reason={merging ? "Merge in progress" : null}>
        {#snippet children(tip)}
          <input
            type="checkbox"
            bind:checked={amend}
            aria-disabled={merging || !canAmend}
            {...tip}
            onclick={(event) => {
              if (merging || !canAmend) event.preventDefault();
            }}
            onchange={toggleAmend}
          />
        {/snippet}
      </ReasonTip>
      Amend last commit
    </label>
    {#if blocked}
      <div class="blocked">
        <p><strong>{identityReason}</strong></p>
        {#each differing as row (row.setting)}
          <p>Expected: {row.profile}</p>
          <p>Found in .git/config: {row.local ?? "(not set)"}</p>
        {/each}
        <button type="button" disabled={fixing} onclick={fix}>
          <Wrench size={16} strokeWidth={1.8} aria-hidden="true" />Fix repository identity
        </button>
      </div>
    {/if}
    <ReasonTip {reason}>
      {#snippet children(tip)}
        <button
          type="button"
          class="commit"
          aria-disabled={reason !== null || busy}
          {...tip}
          onclick={commit}
        >
          <GitCommitHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
          {branch ? `Commit to ${branch}` : "Commit"}
          <kbd aria-hidden="true">{submitLabel()}</kbd>
        </button>
      {/snippet}
    </ReasonTip>
    {#if !blocked}
      {#if identity}
        <p class="identity">✓ Identity matches profile {identity.profile} · {identity.email}</p>
      {/if}
      <!-- « Summary required », « No staged changes » et « Merge in progress » : infobulle seule, sans ligne. -->
      {#if reason === "No profile"}
        <p class="reason">{reason}</p>
      {/if}
    {/if}
    {#if failure}
      <p class="failure" role="alert">{failure}</p>
    {/if}
  </div>
</section>

{#snippet group(title: string, files: FileChangeView[], action: string, run: () => void)}
  {@const id = title === "Staged" ? "staged" : "unstaged"}
  <div class="head">
    <h3>{title} · {files.length}</h3>
    <button type="button" class="all" disabled={files.length === 0} onclick={run}>
      {#if id === "staged"}
        <Minus size={16} strokeWidth={1.8} aria-hidden="true" />
      {:else}
        <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
      {/if}
      {action}
    </button>
  </div>
  <ul class="files" aria-label={title}>
    {#each files as file, i (file.path)}
      <li>
        <button
          type="button"
          class="file"
          data-file={file.path}
          data-group={id}
          aria-current={openFile?.group === id && openFile.path === file.path ? "true" : undefined}
          onclick={() => onopenfile?.(id, i)}
          oncontextmenu={(event) => onfilecontextmenu?.(id, file, event)}
          onkeydown={(event) => {
            // Touche menu ou Maj+F10 : le même menu, au coin bas gauche de la ligne.
            if (!isMenuKey(event)) return;
            event.preventDefault();
            onfilecontextmenu?.(id, file, menuEventAt(event.currentTarget));
          }}
        >
          <FileStatusIcon status={file.status} />
          <span class="path">{file.path}</span>
          {#if file.status === "conflicted"}<span class="conflict">Conflict</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

<style>
  .changes {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    padding: 12px;
    overflow-y: auto;
    background: var(--surface-raised);
    border-left: 1px solid var(--border);
    color: var(--ink);
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  h2 {
    font-size: 14px;
  }

  h3 {
    color: var(--muted);
    font-size: 12px;
    font-weight: 400;
  }

  .clean {
    color: var(--muted);
    font-size: 13px;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  button {
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  button:disabled {
    border-color: var(--border);
    color: var(--muted);
    cursor: default;
  }

  .all {
    padding: 0 8px;
  }

  .title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  /* « Discard all » : petit bouton `danger` sans texte ; atténué, il reste focalisable et dit sa raison en infobulle. */
  .discard-all {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 24px;
    padding: 0;
    border-color: var(--danger);
    color: var(--danger);
  }

  .discard-all:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .discard-all[aria-disabled="true"] {
    border-color: var(--border);
    color: var(--muted);
    cursor: default;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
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
  .check input:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }

  /* Amend pendant un merge : atténué, la raison est en infobulle. */
  .check.off {
    color: var(--muted);
  }

  .check.off input {
    opacity: 0.5;
    cursor: default;
  }

  .identity {
    color: var(--success);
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
    overflow-wrap: anywhere;
  }

  .blocked button {
    align-self: flex-start;
    margin-top: 4px;
  }

  .reason {
    color: var(--muted);
    font-size: 12px;
  }

  .failure {
    color: var(--danger);
    font-size: 12px;
  }

  .commit {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 10px;
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-size: 13px;
    font-weight: 600;
  }

  .commit:not([aria-disabled="true"]) {
    box-shadow: var(--halo-brand);
  }

  /* Au focus clavier, la lueur de focus s'ajoute à celle du bouton au lieu de la remplacer. */
  .commit:not([aria-disabled="true"]):focus-visible {
    box-shadow: var(--halo-brand), var(--halo-focus);
  }

  .commit[aria-disabled="true"] {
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

  .files {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .files li {
    display: flex;
  }

  .files .file {
    display: flex;
    flex: 1;
    gap: 8px;
    align-items: center;
    padding: 2px 4px;
    border: 0;
    border-radius: 5px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .files .file:hover,
  .files .file[aria-current="true"] {
    background: var(--selection);
  }

  /* Fichier ouvert dans `DiffView` : un trait à gauche, pas seulement le fond. */
  .files .file[aria-current="true"] {
    box-shadow: inset 3px 0 0 var(--focus);
  }

  .path {
    font-family: var(--font-mono);
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .conflicts,
  .conflict {
    color: var(--danger);
    font-size: 12px;
    font-weight: 600;
  }

  .conflict {
    margin-left: auto;
    flex: none;
  }
</style>
