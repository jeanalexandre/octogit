<script lang="ts">
  import { onMount } from "svelte";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import Play from "@lucide/svelte/icons/play";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import X from "@lucide/svelte/icons/x";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import ReasonTip from "../components/ReasonTip.svelte";
  import RebaseTodoList from "../components/RebaseTodoList.svelte";
  import {
    openState,
    preview,
    startBlocker,
    todoEntries,
    type RebaseCommit,
    type RebaseEnd,
    type RebaseState,
    type TodoEntry,
  } from "../rebasePlan";
  import { withEmoji } from "../gitmoji";

  /**
   * Composition d'un rebase interactif, par-dessus `History`. Cancel, Échap et Back to graph rendent le graphe tel
   * qu'il était tant que Start rebase n'a pas été cliqué. Start rebase lance la composition (`onstart`, sans éditeur) :
   * un conflit passe la main à `ConflictResolver` (le parent ferme cet écran), une fin sans conflit affiche le résultat.
   */
  let {
    branch,
    baseShort,
    commits,
    pushed = null,
    onstart,
    onback,
  }: {
    /** Branche courante. */
    branch: string;
    /** SHA abrégé de la base : le parent du premier commit de la liste. */
    baseShort: string;
    /** Commits de la plage, du plus ancien au plus récent. */
    commits: RebaseCommit[];
    /** Commits de la plage déjà présents sur la branche distante suivie, ou `null`. */
    pushed?: { count: number; remote: string; branch: string } | null;
    /** Lance le rebase ; rejette avec la sortie de Git s'il est refusé. */
    onstart: (entries: TodoEntry[]) => Promise<RebaseEnd>;
    /** Cancel, Échap ou Back to graph : `History` revient. */
    onback: () => void;
  } = $props();

  const opening = () => openState(commits);
  const first = () => commits[0]?.id ?? null;

  let plan: RebaseState = $state.raw(opening());
  let selected: string | null = $state(first());
  let root: HTMLElement | undefined = $state();
  let running = $state(false);
  /** Fin sans conflit : n commits d'origine, m commits produits relus de la branche réécrite. */
  let done: { before: number; after: number } | null = $state(null);

  const view = $derived(preview(commits, plan, baseShort));
  /** L'identité ne désactive pas Start rebase (S-91) : `onstart` du parent la refuse par un `Toast`. */
  const blocker = $derived(startBlocker(plan));

  async function start() {
    if (running || blocker !== null || done !== null) return;
    running = true;
    try {
      const result = await onstart(todoEntries(plan));
      if ("refused" in result || result.conflict) return;
      done = { before: commits.length, after: result.produced };
    } catch {
      // Le parent a déjà dit l'erreur en `Toast` ; la garde « Operation in progress. » n'en a pas.
    } finally {
      running = false;
    }
  }

  onMount(() => {
    root?.querySelector<HTMLElement>(".pick")?.focus();
  });

  /** Reset : actions, ordre et messages de l'ouverture. */
  function reset() {
    plan = opening();
    selected = first();
  }

  /** Échap ramène au graphe, sauf si un autre élément l'a déjà pris. */
  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.defaultPrevented && !running) {
      event.preventDefault();
      onback();
    }
  }
</script>

<svelte:window {onkeydown} />

<section class="rebase" aria-label="Interactive rebase" bind:this={root}>
  <header>
    <h1>
      Interactive rebase of <strong>{branch}</strong>
      <span class="muted">onto</span>
      <code>{baseShort}</code>
    </h1>
    <button type="button" class="control" onclick={onback}>
      <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />Back to graph
      <kbd>Esc</kbd>
    </button>
  </header>

  <div class="body">
    <div class="main">
      {#if done === null}
        {#if pushed !== null}
          <p class="alert" role="status">
            <TriangleAlert size={16} strokeWidth={1.8} aria-hidden="true" />{pushed.count}
            {pushed.count === 1 ? "commit" : "commits"} already pushed to {pushed.remote}/{pushed.branch}:
            a force push will be needed.
          </p>
        {/if}
        <p class="hint">
          Oldest at the top. Arrow keys select a commit; drag it, or use Alt+Arrow keys or the row
          buttons, to move it. Action shortcuts: p r s f d.
        </p>
        <RebaseTodoList
          {plan}
          {selected}
          onchange={(next) => (plan = next)}
          onselect={(id) => (selected = id)}
        />
      {/if}
    </div>

    <aside class="preview" aria-label="Preview">
      <h2>Preview</h2>
      <div class="columns">
        {#each [view.before, view.after] as column (column.title)}
          <section aria-labelledby="preview-{column.title.split(' ')[0]}">
            <h3 id="preview-{column.title.split(' ')[0]}">{column.title}</h3>
            <ul>
              {#each column.items as item (item.id)}
                <li data-action={item.action}>
                  <span class="node" aria-hidden="true">{item.initials}</span>{withEmoji(
                    item.summary,
                  )}
                </li>
              {/each}
              <li class="base"><code>{column.base}</code> <span class="muted">base</span></li>
            </ul>
          </section>
        {/each}
      </div>
    </aside>
  </div>

  <footer>
    {#if done !== null}
      <span class="done" role="status">
        {`✓ Rebase complete · ${done.before} → ${done.after} ${done.after === 1 ? "commit" : "commits"}. Graph updated.`}
      </span>
    {:else}
      {#if running}
        <span class="reason" role="status">Rebase in progress…</span>
      {/if}
      <button type="button" class="control" disabled={running} onclick={reset}>
        <RotateCcw size={16} strokeWidth={1.8} aria-hidden="true" />Reset
      </button>
      <button type="button" class="control" disabled={running} onclick={onback}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" />Cancel
      </button>
      <!-- aria-disabled et non disabled : le focus clavier reste sur le bouton, qui dit sa raison en infobulle. -->
      <ReasonTip reason={running ? null : blocker}>
        {#snippet children(tip)}
          <button
            type="button"
            class="control primary"
            class:off={blocker !== null}
            disabled={running}
            aria-disabled={blocker !== null ? "true" : undefined}
            {...tip}
            onclick={start}
          >
            <Play size={16} strokeWidth={1.8} aria-hidden="true" />Start rebase
          </button>
        {/snippet}
      </ReasonTip>
    {/if}
  </footer>
</section>

<style>
  .rebase {
    display: flex;
    flex-direction: column;
    height: calc(100vh - var(--banner-h, 0px));
    background: var(--surface);
    color: var(--ink);
  }

  header,
  footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background: var(--surface-raised);
  }

  header {
    justify-content: space-between;
    border-bottom: 1px solid var(--border);
  }

  footer {
    justify-content: flex-end;
    border-top: 1px solid var(--border);
  }

  h1 {
    margin: 0;
    font-size: 13px;
    font-weight: 400;
  }

  h1 code,
  .base code {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .muted,
  .reason,
  .hint {
    color: var(--muted);
    font-size: 12px;
  }

  .hint {
    margin: 0 0 8px;
  }

  .alert,
  .done {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 8px;
    font-size: 12px;
  }

  .alert {
    padding: 6px 10px;
    border: 1px solid var(--warning);
    border-radius: 7px;
    color: var(--ink);
  }

  .done {
    margin: 0;
    color: var(--success);
    font-weight: 600;
  }

  kbd {
    padding: 0 4px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    font: inherit;
    font-size: 12px;
    color: var(--muted);
  }

  .control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .control.primary:not(:disabled) {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-weight: 600;
  }

  .control:disabled,
  .control.off {
    color: var(--muted);
    cursor: default;
  }

  .control.primary.off:not(:disabled) {
    border-color: var(--border-strong);
    background: transparent;
    color: var(--muted);
    font-weight: 400;
  }

  .control:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    flex: 1;
    min-height: 0;
  }

  .main {
    min-width: 0;
    padding: 12px 16px;
    overflow: auto;
  }

  .preview {
    padding: 12px 16px;
    border-left: 1px solid var(--border);
    background: var(--surface-raised);
    overflow: auto;
  }

  h2 {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
  }

  h3 {
    margin: 0 0 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }

  .columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 12px;
  }

  li {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 6px;
    border-left: 3px solid var(--lane-1);
    overflow-wrap: anywhere;
  }

  /* Barre d'action de la colonne « Before » : la même que celle de la ligne, contre la bande de lane. */
  li[data-action]:not([data-action="pick"])::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 3px;
  }

  li[data-action="reword"]::before {
    background: var(--link);
  }

  li[data-action="squash"]::before {
    background: var(--rebase-squash);
  }

  li[data-action="fixup"]::before {
    background: color-mix(in srgb, var(--rebase-squash) 50%, transparent);
  }

  li[data-action="drop"]::before {
    background: var(--danger);
  }

  li.base {
    border-left-color: var(--lane-2);
  }

  .node {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border: 2px solid var(--lane-1);
    border-radius: 50%;
    font-size: 12px;
    font-weight: 700;
  }
</style>
