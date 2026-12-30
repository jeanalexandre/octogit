<script lang="ts">
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Check from "@lucide/svelte/icons/check";
  import Columns2 from "@lucide/svelte/icons/columns-2";
  import Eye from "@lucide/svelte/icons/eye";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import Rows2 from "@lucide/svelte/icons/rows-2";
  import { untrack } from "svelte";
  import type {
    DiffLayout,
    DiffLineView_Serialize as DiffLineView,
    FileChangeView,
    FileDiffView_Serialize as FileDiffView,
  } from "../bindings";
  import { pairLines, wordSegments } from "../changedWords";
  import FileStatusIcon from "../components/FileStatusIcon.svelte";
  import FilePath from "../components/FilePath.svelte";
  import TruncatedText from "../components/TruncatedText.svelte";
  import { keepTextSelection } from "../keepTextSelection";
  import { OVERLAYS, TEXT_FIELDS } from "../overlays";
  import { withEmoji } from "../gitmoji";
  import { colorize, languageOf, lineParts, type Spans, type SyntaxLine } from "../syntax";

  let {
    mode = "commit",
    commit = "",
    parent = null,
    summary = "",
    files,
    start,
    onindex,
    revision = null,
    layout: saved = "unified",
    onlayout,
    loadDiff,
    apply,
    onclose,
  }: {
    /**
     * `commit` : un fichier d'un commit, en lecture seule. `work` : un fichier non indexé de l'arbre de travail,
     * `staged` : un fichier indexé ; en unifié, avec Stage / Unstage du fichier, d'un bloc ou de lignes.
     */
    mode?: "commit" | "work" | "staged";
    /** Identifiant complet du commit dont on montre un fichier (mode commit). */
    commit?: string;
    /** Identifiant complet du premier parent (côté « before »), `null` pour un commit racine. */
    parent?: string | null;
    /** Titre du commit (première ligne du message). */
    summary?: string;
    /** Fichiers du commit (ordre de `CommitDetail`) ou du groupe de `WorkingChanges` : « File i / n » les parcourt. */
    files: FileChangeView[];
    /** Rang (depuis 0) du fichier ouvert ; suit le parent, qui le change quand un autre fichier est choisi ailleurs. */
    start: number;
    /** Previous file ou Next file : le rang du fichier maintenant affiché. */
    onindex?: (index: number) => void;
    /** Change quand l'arbre de travail a changé (modes travail et indexé) : le diff du fichier est relu. */
    revision?: unknown;
    /** Affichage mémorisé du mode commit ; les modes travail et indexé restent en unifié. */
    layout?: DiffLayout;
    /** L'autre affichage est choisi : à mémoriser. */
    onlayout?: (layout: DiffLayout) => void;
    /** Lit le diff d'un fichier ; rejette avec un message si la lecture échoue. */
    loadDiff: (file: string) => Promise<FileDiffView>;
    /**
     * Modes travail et indexé : Stage ou Unstage du fichier (`lines` à `null`) ou des lignes de ce rang dans le
     * diff (un bloc : toutes ses lignes) ; rejette avec un message si Git refuse. Le diff est relu ensuite.
     */
    apply?: (change: { file: string; lines: number[] | null }) => Promise<void>;
    /** Échap ou « Back to graph » : retour au graphe. */
    onclose: () => void;
  } = $props();

  type Loaded =
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "ready"; diff: FileDiffView };

  /** Repart du parent, puis suit Previous file et Next file (le parent les reçoit aussi). */
  let index = $derived(start);
  let layout: DiffLayout = $derived(saved);
  let loaded: Loaded = $state({ kind: "loading" });
  /** Incrémenté après chaque Stage / Unstage : le diff du fichier est relu. */
  let reloads = $state(0);
  let loadedKey = "";
  /** Rangs des lignes choisies (modes travail et indexé), triés. */
  let selected: number[] = $state([]);
  let anchor: number | null = null;
  let dragFrom: number | null = null;
  let busy = $state(false);
  let actionError: string | null = $state(null);

  const working = $derived(mode !== "commit");
  const verb = $derived(mode === "staged" ? "Unstage" : "Stage");
  /** Un renommage indexé ne se désindexe que en entier : ni bloc ni lignes (seul Unstage file reste). */
  const wholeFileOnly = $derived(mode === "staged" && files[index].status === "renamed");

  /** Au-delà de ce nombre de lignes rendues, le diff est replié : rien n'est rendu avant « Show diff ». */
  const LINE_LIMIT = 5000;
  /** Diff (clé `opened`) dont l'état replié a été affiché par « Show diff » (replié de nouveau en changeant de fichier). */
  let revealed: string | null = $state(null);
  /** Le diff lu est trop gros et n'a pas été demandé : replié, sans aucune ligne rendue. */
  const folded = $derived.by(() => {
    const read = loaded as Loaded;
    return (
      read.kind === "ready" &&
      !read.diff.binary &&
      read.diff.lines.length > LINE_LIMIT &&
      revealed !== opened
    );
  });

  /** Parties des lignes aux mots surlignés, les mêmes dans tous les modes ; jamais calculées pour un diff replié. */
  const words = $derived.by(() => {
    const read = loaded as Loaded;
    return read.kind === "ready" && !folded ? wordSegments(read.diff.lines) : null;
  });

  /** Couleurs reçues pour les lignes du diff affiché ; `null` : texte uni. Un nouvel objet à chaque lot reçu. */
  let syntax: { of: WeakMap<DiffLineView, SyntaxLine> } | null = $state.raw(null);

  // Le diff est déjà affiché en texte uni : ses couleurs arrivent ensuite, par lots. Jamais au-delà de `LINE_LIMIT`.
  $effect(() => {
    const read = loaded as Loaded;
    syntax = null;
    if (read.kind !== "ready" || read.diff.lines.length > LINE_LIMIT) return;
    const language = languageOf(read.diff.path);
    if (!language) return;
    const lines = read.diff.lines;
    const of = new WeakMap<DiffLineView, SyntaxLine>();
    let next = 0;
    return colorize(
      language,
      untrack(() => lines.map(({ kind, text }) => ({ kind, text }))),
      (colored) => {
        for (const line of colored ?? []) of.set(lines[next++], line);
        keepTextSelection(section, () => (syntax = colored && { of }));
      },
    );
  });

  /**
   * Seules les lignes proches de la zone visible sont colorées, par blocs de `BLOCK` : chaque partie colorée est un
   * élément de la page, et un diff aux lignes denses en compterait des centaines de milliers, qui la figent.
   */
  const BLOCK = 10;
  /** Par rang de bloc ; un objet, pas un `SvelteSet` : un bloc qui change ne fait relire que ses lignes. */
  const near: Record<number, boolean> = $state({});

  /** Sur la première ligne de chaque bloc : le colore quand il approche, le rend au texte uni quand il s'éloigne. */
  function watchBlock(node: HTMLElement, row: number) {
    if (row % BLOCK !== 0) return;
    const block = row / BLOCK;
    const observer = new IntersectionObserver(
      (entries) => {
        const close = entries[entries.length - 1].isIntersecting;
        if (close !== (near[block] ?? false))
          keepTextSelection(section, () => (near[block] = close));
      },
      // Plus que la hauteur d'un bloc, barres « Hunk » comprises : son début peut être loin au-dessus de l'écran.
      { root: node.closest(".scroller"), rootMargin: "400px 0px" },
    );
    observer.observe(node);
    return {
      destroy() {
        observer.disconnect();
        near[block] = false;
      },
    };
  }

  /**
   * Couleurs d'une ligne affichée au rang `row`, d'après l'ancienne version du fichier (`before`) ou la nouvelle ;
   * aucune tant qu'elle est loin de la zone visible.
   */
  function spansOf(line: DiffLineView, row: number, version: keyof SyntaxLine): Spans | undefined {
    if (!near[Math.floor(row / BLOCK)]) return undefined;
    return syntax?.of.get(line)?.[version] ?? undefined;
  }

  /** Les parties d'une ligne ; `null` : son texte, d'un seul tenant. */
  function partsOf(line: DiffLineView, spans: Spans | undefined) {
    const marked = words?.get(line);
    return marked || spans?.length ? lineParts(line.text, marked, spans) : null;
  }

  /** « 6 214 » : milliers séparés par une espace. */
  const grouped = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  const file = $derived(files[index]);
  /** Ce qui est ouvert : le même chemin est un autre diff dans un autre commit, ou entre Unstaged et Staged. */
  const opened = $derived([mode, commit, file.path].join("\n"));

  $effect(() => {
    const key = opened;
    const path = untrack(() => file.path);
    void reloads;
    void revision;
    let stale = false;
    // Une relecture (Stage / Unstage, arbre changé) garde le diff affiché jusqu'à l'arrivée du nouveau.
    if (loadedKey !== key) {
      loaded = { kind: "loading" };
      selected = [];
      anchor = null;
      actionError = null;
      loadedKey = key;
    }
    untrack(() => loadDiff(path))
      .then((diff) => {
        if (stale) return;
        // Relu à l'identique : le diff affiché reste, avec ses couleurs et ses lignes choisies.
        if (loaded.kind === "ready" && JSON.stringify(loaded.diff) === JSON.stringify(diff)) return;
        // Les lignes choisies sont des rangs : dans un autre diff du même fichier, elles en désigneraient d'autres.
        selected = [];
        anchor = null;
        loaded = { kind: "ready", diff };
      })
      .catch((e: unknown) => {
        if (!stale)
          loaded = {
            kind: "error",
            message: typeof e === "string" ? e : "Could not read this diff.",
          };
      });
    return () => {
      stale = true;
    };
  });

  function step(delta: number) {
    const next = index + delta;
    if (next < 0 || next >= files.length) return;
    index = next;
    onindex?.(next);
  }

  let section: HTMLElement | undefined = $state();
  /**
   * Un menu, un sélecteur, un dialogue ou le volet flottant était ouvert quand Échap a été pressé : lu en phase de
   * capture, avant que son propre écouteur ne le ferme (tous n'appellent pas `preventDefault`).
   */
  let overlayOpen = false;

  function onkeydowncapture(event: KeyboardEvent) {
    if (event.key === "Escape") overlayOpen = document.querySelector(OVERLAYS) !== null;
  }

  /** Échap ferme d'abord ce qui est ouvert ailleurs ; dans un champ, il quitte la saisie (gardée) pour le diff. */
  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented || overlayOpen) return;
    if (event.target instanceof Element && event.target.closest(TEXT_FIELDS)) {
      section?.focus();
      return;
    }
    event.preventDefault();
    onclose();
  }

  function chooseLayout(next: DiffLayout) {
    if (next === layout) return;
    layout = next;
    onlayout?.(next);
  }

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  /** « c41d8e0 (before) » ; sans identifiant (commit racine, pas de parent) : le mot seul. */
  function side(id: string | null, word: "before" | "after"): string {
    return id ? `${id.slice(0, 7)} (${word})` : word;
  }

  function size(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function binarySizes(diff: FileDiffView): string {
    if (diff.oldSize !== null && diff.newSize !== null)
      return `${size(diff.oldSize)} → ${size(diff.newSize)}`;
    if (diff.newSize !== null) return `${size(diff.newSize)} (new)`;
    if (diff.oldSize !== null) return `${size(diff.oldSize)} (deleted)`;
    return "";
  }

  function counts(lines: DiffLineView[]) {
    return {
      added: lines.filter((l) => l.kind === "added").length,
      removed: lines.filter((l) => l.kind === "removed").length,
    };
  }

  const MARKS = { context: "", added: "+", removed: "−" } as const;

  const changed = (lines: DiffLineView[], i: number) => lines[i]?.kind !== "context";

  /** Un bloc : des lignes modifiées consécutives. Rang de ses lignes, dans l'ordre du diff. */
  function hunks(lines: DiffLineView[]): number[][] {
    const out: number[][] = [];
    lines.forEach((line, i) => {
      if (line.kind === "context") return;
      if (i > 0 && changed(lines, i - 1)) out[out.length - 1].push(i);
      else out.push([i]);
    });
    return out;
  }

  /** Les lignes modifiées entre deux rangs inclus. */
  function between(lines: DiffLineView[], a: number, b: number): number[] {
    const out: number[] = [];
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (changed(lines, i)) out.push(i);
    return out;
  }

  const union = (a: number[], b: number[]) => [...new Set([...a, ...b])].sort((x, y) => x - y);

  /** Appui dans la marge : Maj étend depuis l'ancrage, sinon choisit cette ligne et démarre un glissé. */
  function pressLine(lines: DiffLineView[], i: number, event: PointerEvent) {
    if (event.button !== 0) return;
    if (event.shiftKey && anchor !== null) {
      selected = union(selected, between(lines, anchor, i));
    } else {
      anchor = i;
      selected = [i];
    }
    dragFrom = i;
  }

  /** Glissé dans la marge : la sélection va de la ligne pressée à la ligne survolée. */
  function dragOver(lines: DiffLineView[], i: number) {
    if (dragFrom !== null) selected = between(lines, dragFrom, i);
  }

  /** Clavier (Entrée, Espace sur la ligne focalisée) : bascule la ligne, Maj étend depuis l'ancrage. */
  function clickLine(lines: DiffLineView[], i: number, event: MouseEvent) {
    // Un clic de souris est déjà traité à l'appui (`detail` à 0 pour le clavier seulement).
    if (event.detail !== 0) return;
    if (event.shiftKey && anchor !== null) {
      selected = union(selected, between(lines, anchor, i));
    } else {
      anchor = i;
      selected = selected.includes(i) ? selected.filter((n) => n !== i) : union(selected, [i]);
    }
  }

  async function run(lines: number[] | null) {
    if (!apply || busy) return;
    busy = true;
    actionError = null;
    const key = opened;
    const before = revision;
    try {
      await apply({ file: file.path, lines });
      // Un autre fichier a été ouvert pendant l'écriture : rien à relire ni à dire ici.
      if (opened !== key) return;
      selected = [];
      anchor = null;
      // Le parent a déjà publié le nouvel arbre : la relecture est lancée par `revision`.
      if (revision === before) reloads++;
    } catch (e) {
      if (opened !== key) return;
      actionError = typeof e === "string" ? e : "Git refused this change.";
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window {onkeydowncapture} {onkeydown} onpointerup={() => (dragFrom = null)} />

{#snippet verbIcon()}
  {#if mode === "staged"}
    <Minus size={16} strokeWidth={1.8} aria-hidden="true" />
  {:else}
    <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
  {/if}
{/snippet}

<!-- Sans espace ni retour à la ligne entre les balises : le texte copié est exactement celui de la ligne. -->
<!-- prettier-ignore -->
{#snippet text(line: DiffLineView, row: number, version: keyof SyntaxLine)}
  {@const spans = spansOf(line, row, version)}
  {@const parts = partsOf(line, spans)}
  <span class="t">{#if parts}{#each parts as part, i (i)}{#if part.changed}<span class="word">{part.text}</span>{:else if part.syntax}<span data-syntax={part.syntax}>{part.text}</span>{:else}{part.text}{/if}{/each}{:else}{line.text}{/if}</span>
{/snippet}

<section class="diff" aria-label="File diff" tabindex="-1" bind:this={section} use:focusOnMount>
  <!-- Deux lignes, quelle que soit la largeur : à 1 280 px, la zone du graphe n'a qu'environ 710 px. -->
  <header>
    <div class="line">
      <button type="button" class="control back" onclick={() => onclose()}>
        <ChevronLeft size={16} strokeWidth={1.8} /> Back to graph <kbd>Esc</kbd>
      </button>
      {#if working}
        <span class="summary">{mode === "staged" ? "Staged changes" : "Working changes"}</span>
      {:else}
        <span class="sha">{commit.slice(0, 7)}</span>
        <span class="summary"><TruncatedText text={withEmoji(summary)} /></span>
      {/if}
      <span class="grow"></span>
      <span class="pager">
        <button
          type="button"
          class="control icon"
          aria-label="Previous file"
          disabled={index === 0}
          onclick={() => step(-1)}
        >
          <ChevronLeft size={16} strokeWidth={1.8} />
        </button>
        <span class="position">File {index + 1} / {files.length}</span>
        <button
          type="button"
          class="control icon"
          aria-label="Next file"
          disabled={index === files.length - 1}
          onclick={() => step(1)}
        >
          <ChevronRight size={16} strokeWidth={1.8} />
        </button>
      </span>
      {#if !working}
        <span class="segmented" role="radiogroup" aria-label="Diff layout">
          <button
            type="button"
            role="radio"
            class="control icon"
            aria-checked={layout === "split"}
            aria-label="Side by side"
            title="Side by side"
            onclick={() => chooseLayout("split")}
          >
            <Columns2 size={16} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            role="radio"
            class="control icon"
            aria-checked={layout === "unified"}
            aria-label="Unified"
            title="Unified"
            onclick={() => chooseLayout("unified")}
          >
            <Rows2 size={16} strokeWidth={1.8} />
          </button>
        </span>
      {/if}
    </div>
    <div class="line">
      <FileStatusIcon status={file.status} />
      <FilePath path={file.path} />
      {#if loaded.kind === "ready" && !loaded.diff.binary}
        {@const total = counts(loaded.diff.lines)}
        <span class="stats">+{total.added} −{total.removed}</span>
      {/if}
      <span class="grow"></span>
      {#if working && loaded.kind === "ready"}
        {#if !loaded.diff.binary && !folded}
          <button
            type="button"
            class="control"
            disabled={selected.length === 0 || busy || wholeFileOnly}
            onclick={() => run(selected)}
          >
            {@render verbIcon()}{verb} selected lines
          </button>
        {/if}
        <button type="button" class="control primary" disabled={busy} onclick={() => run(null)}>
          {@render verbIcon()}{verb} file
        </button>
      {/if}
    </div>
  </header>

  {#if actionError}
    <p class="error" role="alert">{actionError}</p>
  {/if}
  {#if loaded.kind === "error"}
    <p class="error" role="alert">{loaded.message}</p>
  {:else if loaded.kind === "ready"}
    {@const diff = loaded.diff}
    {#if diff.binary}
      <p class="notice">
        Binary file · {binarySizes(diff)}. No text diff.
      </p>
    {:else if folded}
      <div class="notice big">
        <p>Diff too large to display ({grouped(diff.lines.length)} lines).</p>
        <button type="button" class="control" onclick={() => (revealed = opened)}>
          <Eye size={16} strokeWidth={1.8} aria-hidden="true" />
          Show diff
        </button>
      </div>
    {:else if working}
      {@const all = diff.lines}
      {@const blocks = hunks(all)}
      {#if blocks.length === 0}
        <p class="notice">No more changes in this file</p>
      {:else}
        <div class="scroller">
          <div class="pane" data-layout="unified">
            {#each all as line, i (i)}
              {#if line.kind !== "context" && !changed(all, i - 1)}
                {@const block = blocks.find((b) => b[0] === i)!}
                <div class="hunk bar">
                  <span>Hunk {blocks.indexOf(block) + 1} / {blocks.length}</span>
                  <button
                    type="button"
                    class="control"
                    disabled={busy || wholeFileOnly}
                    onclick={() => run(block)}
                  >
                    {@render verbIcon()}{verb} hunk
                  </button>
                </div>
              {/if}
              <div
                class="ln unified work"
                use:watchBlock={i}
                data-kind={line.kind}
                data-selected={selected.includes(i) ? "true" : undefined}
              >
                {#if line.kind !== "context"}
                  <button
                    type="button"
                    class="sel"
                    data-line={i}
                    aria-label="Select {line.kind} line {line.newNumber ?? line.oldNumber}"
                    aria-pressed={selected.includes(i)}
                    onpointerdown={(e) => pressLine(all, i, e)}
                    onpointerenter={() => dragOver(all, i)}
                    onclick={(e) => clickLine(all, i, e)}
                  >
                    {#if selected.includes(i)}<Check size={12} strokeWidth={2} />{/if}
                  </button>
                {:else}
                  <span></span>
                {/if}
                <span class="n">{line.oldNumber ?? ""}</span>
                <span class="n">{line.newNumber ?? ""}</span>
                <span class="mark">{MARKS[line.kind]}</span>
                {@render text(line, i, line.kind === "removed" ? "before" : "after")}
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {:else}
      <div class="scroller">
        {#if layout === "unified"}
          <div class="pane" data-layout="unified">
            {#each diff.lines as line, i (i)}
              <div class="ln unified" data-kind={line.kind} use:watchBlock={i}>
                <span class="n">{line.oldNumber ?? ""}</span>
                <span class="n">{line.newNumber ?? ""}</span>
                <span class="mark">{MARKS[line.kind]}</span>
                {@render text(line, i, line.kind === "removed" ? "before" : "after")}
              </div>
            {/each}
          </div>
        {:else}
          {@const rows = pairLines(diff.lines)}
          <div class="split">
            {#if diff.status !== "added"}
              <div class="pane" data-side="before">
                <div class="lines">
                  <div class="hunk">
                    {diff.status === "deleted" ? "deleted" : side(parent, "before")}
                  </div>
                  {#each rows as row, i (i)}
                    {#if row.before}
                      <div class="ln" data-kind={row.before.kind} use:watchBlock={i}>
                        <span class="n">{row.before.oldNumber ?? ""}</span>
                        <span class="mark">{MARKS[row.before.kind]}</span>
                        {@render text(row.before, i, "before")}
                      </div>
                    {:else}
                      <div class="ln filler" aria-hidden="true" use:watchBlock={i}></div>
                    {/if}
                  {/each}
                </div>
              </div>
            {/if}
            {#if diff.status !== "deleted"}
              <div class="pane" data-side="after">
                <div class="lines">
                  <div class="hunk">
                    {diff.status === "added" ? "new" : side(commit, "after")}
                  </div>
                  {#each rows as row, i (i)}
                    {#if row.after}
                      <div class="ln" data-kind={row.after.kind} use:watchBlock={i}>
                        <span class="n">{row.after.newNumber ?? ""}</span>
                        <span class="mark">{MARKS[row.after.kind]}</span>
                        {@render text(row.after, i, "after")}
                      </div>
                    {:else}
                      <div class="ln filler" aria-hidden="true" use:watchBlock={i}></div>
                    {/if}
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</section>

<style>
  .diff {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--surface);
    color: var(--ink);
    outline: none;
  }

  header {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
    font-size: 13px;
  }

  /* Hauteur fixe : la ligne ne bouge pas quand les boutons Stage arrivent avec le diff. */
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 26px;
  }

  .grow {
    flex: 1;
  }

  /* Seuls le titre et le chemin cèdent de la place. */
  .control,
  .sha,
  .stats,
  .pager,
  .segmented {
    flex: none;
    white-space: nowrap;
  }

  .control {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .control.icon {
    padding: 3px 6px;
  }

  .control:hover:not(:disabled) {
    background: var(--selection);
  }

  .control:disabled {
    color: var(--muted);
    cursor: default;
  }

  .control:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .control[aria-checked="true"] {
    background: var(--selection);
    border-color: var(--ink);
  }

  .segmented {
    display: inline-flex;
    gap: 4px;
  }

  .pager {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  kbd {
    color: var(--muted);
    font: inherit;
    font-size: 12px;
  }

  .sha,
  .stats {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .summary,
  .stats,
  .position {
    color: var(--muted);
    font-size: 12px;
  }

  .summary {
    min-width: 0;
  }

  .error {
    margin: 12px 16px;
    padding: 8px 12px;
    border: 1px solid var(--danger);
    border-radius: 7px;
    color: var(--danger);
  }

  .notice {
    margin: 16px;
    color: var(--muted);
    font-size: 13px;
  }

  .notice.big p {
    margin: 0 0 8px;
  }

  .scroller {
    flex: 1;
    min-height: 0;
    /* Une ligne trop longue défile ici, dans les deux sens ; la largeur de la zone ne dépend jamais de son contenu. */
    overflow: auto;
    container-type: inline-size;
  }

  .split {
    display: flex;
    min-height: 100%;
  }

  .split .pane {
    flex: 1;
    min-width: 0;
    overflow-x: auto;
  }

  .split .pane + .pane {
    border-left: 1px solid var(--border);
  }

  .pane {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  /* Aussi large que la plus longue ligne : le fond des lignes suit le défilement horizontal. */
  .pane[data-layout="unified"],
  .lines {
    width: max-content;
    min-width: 100%;
  }

  .hunk {
    padding: 4px 12px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
    color: var(--muted);
  }

  .ln {
    display: grid;
    grid-template-columns: 48px 16px 1fr;
    min-height: 18px;
    line-height: 18px;
    white-space: pre;
  }

  .ln.unified {
    grid-template-columns: 48px 48px 16px 1fr;
  }

  .ln.unified.work {
    grid-template-columns: 24px 48px 48px 16px 1fr;
  }

  /* La barre d'un bloc garde la largeur visible : son bouton reste à l'écran quand le code défile. */
  .hunk.bar {
    position: sticky;
    left: 0;
    box-sizing: border-box;
    width: 100cqi;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .control.primary {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-weight: 600;
  }

  .control.primary:hover:not(:disabled) {
    background: var(--brand);
  }

  .control.primary:disabled {
    border-color: var(--border);
    background: transparent;
    color: var(--muted);
  }

  .sel {
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    align-self: center;
    justify-self: center;
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
    user-select: none;
  }

  .sel:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .sel[aria-pressed="true"] {
    background: var(--selection);
    border-color: var(--ink);
  }

  .ln[data-selected="true"] {
    box-shadow: inset 3px 0 0 var(--focus);
  }

  .n {
    padding-right: 8px;
    color: var(--muted);
    text-align: right;
    user-select: none;
  }

  .mark {
    text-align: center;
  }

  /* Exception à la règle globale (`app.css`) : le texte du diff reste sélectionnable et copiable. */
  .t {
    user-select: text;
    -webkit-user-select: text;
  }

  .ln[data-kind="added"] {
    background: color-mix(in srgb, var(--success) 18%, transparent);
  }

  .ln[data-kind="removed"] {
    background: color-mix(in srgb, var(--danger) 18%, transparent);
  }

  /* Mot modifié : 30 % de plus sur le fond de la ligne (`docs/ux/tokens.md`, « Dérivés »). */
  .ln[data-kind="added"] .word {
    background: color-mix(in srgb, var(--success) 30%, transparent);
  }

  .ln[data-kind="removed"] .word {
    background: color-mix(in srgb, var(--danger) 30%, transparent);
  }

  /* Couleurs de syntaxe ; le reste du code, et un mot modifié, gardent `ink`. */
  [data-syntax="keyword"] {
    color: var(--syntax-keyword);
  }
  [data-syntax="string"] {
    color: var(--syntax-string);
  }
  [data-syntax="number"] {
    color: var(--syntax-number);
  }
  [data-syntax="function"] {
    color: var(--syntax-function);
  }
  [data-syntax="type"] {
    color: var(--syntax-type);
  }
  [data-syntax="comment"] {
    color: var(--syntax-comment);
  }

  .ln.filler {
    background: var(--surface-raised);
  }
</style>
