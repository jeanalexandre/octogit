<script lang="ts">
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Check from "@lucide/svelte/icons/check";
  import Columns2 from "@lucide/svelte/icons/columns-2";
  import Eye from "@lucide/svelte/icons/eye";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import Rows2 from "@lucide/svelte/icons/rows-2";
  import { tick, untrack } from "svelte";
  import type {
    DiffLayout,
    DiffLineView_Serialize as DiffLineView,
    FileChangeView,
    FileDiffView_Serialize as FileDiffView,
  } from "../bindings";
  import { pairLines, wordSegments } from "../changedWords";
  import DiffOverview from "../components/DiffOverview.svelte";
  import FileStatusIcon from "../components/FileStatusIcon.svelte";
  import FilePath from "../components/FilePath.svelte";
  import TruncatedText from "../components/TruncatedText.svelte";
  import { BAR, LINE, blockAround, diffMap, marksOf, type Row } from "../diffMap";
  import { keepTextSelection } from "../keepTextSelection";
  import { nearRows } from "../nearRows.svelte";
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
     * diff (un bloc : toutes ses lignes) ; rejette avec un message si Git refuse. Le diff est relu ensuite, ou le parent
     * en ouvre un autre si le fichier a quitté sa liste.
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

  const { isNear, watchRow } = nearRows(() => section, ".scroller");

  /**
   * Couleurs d'une ligne affichée au rang `row`, d'après l'ancienne version du fichier (`before`) ou la nouvelle ;
   * aucune tant qu'elle est loin de la zone visible.
   */
  function spansOf(line: DiffLineView, row: number, version: keyof SyntaxLine): Spans | undefined {
    if (!isNear(row)) return undefined;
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
      treated = null;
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
        const reread = loaded.kind === "ready";
        loaded = { kind: "ready", diff };
        // Un diff qui apparaît s'aligne seul (`openScroller`).
        if (reread) void settle();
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

  /** Le diff affiché ligne par ligne ; `null` : en lecture, en erreur, binaire ou replié. */
  const shown = $derived.by(() => {
    const read = loaded as Loaded;
    return read.kind === "ready" && !read.diff.binary && !folded ? read.diff : null;
  });
  /** Rangées côte à côte ; `null` en unifié. */
  const pairs = $derived(shown && !working && layout === "split" ? pairLines(shown.lines) : null);
  const rows: Row[] = $derived(
    pairs
      ? pairs.map(({ before, after }) => ({
          removed: before?.kind === "removed",
          added: after?.kind === "added",
        }))
      : (shown?.lines ?? []).map(({ kind }) => ({
          removed: kind === "removed",
          added: kind === "added",
        })),
  );
  const map = $derived(diffMap(rows, pairs ? "header" : working ? "hunks" : "none"));
  /** Bloc qui commence à chaque rang. */
  const starts = $derived(new Map(map.blocks.map((block, i) => [block.start, i])));

  let scroller: HTMLElement | undefined;
  let scrollTop = $state(0);
  let viewHeight = $state(0);
  /** Bloc visé par l'ouverture, un bouton ou un Stage hunk ; `null` après un défilement à la main. */
  let aimed: number | null = $state(null);
  /** Défilement posé par le code : l'événement `scroll` qui le suit n'est pas un geste. */
  let placed = 0;
  /** Rang du bloc en cours de Stage ou d'Unstage : le diff relu s'aligne sur celui qui prend sa place. */
  let treated: number | null = null;

  const around = $derived(
    aimed === null
      ? blockAround(map, scrollTop, viewHeight)
      : { current: aimed, previous: aimed - 1, next: aimed + 1 },
  );

  function place(top: number) {
    if (!scroller) return;
    scroller.scrollTop = top;
    placed = scrollTop = scroller.scrollTop;
  }

  function align(block: number) {
    if (!map.blocks[block]) return;
    aimed = block;
    place(map.alignTop(block));
  }

  /** La zone apparaît avec son diff : alignée avant d'être peinte, elle ne montre jamais d'abord le haut du fichier. */
  function openScroller(node: HTMLElement) {
    scroller = node;
    aimed = null;
    viewHeight = node.clientHeight;
    place(0);
    align(0);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => (viewHeight = node.clientHeight));
    observer?.observe(node);
    return {
      destroy() {
        observer?.disconnect();
        scroller = undefined;
      },
    };
  }

  function onscroll() {
    if (!scroller) return;
    scrollTop = scroller.scrollTop;
    // Un contenu plus court ou une zone plus haute ramène le défilement à sa limite : ce n'est pas un geste non plus.
    placed = Math.min(placed, scroller.scrollHeight - scroller.clientHeight);
    if (Math.abs(scrollTop - placed) >= 1) aimed = null;
  }

  /** Un autre diff du même fichier est affiché : aligné après un Stage hunk, sinon au même défilement. */
  async function settle() {
    const next = treated;
    treated = null;
    if (next === null) aimed = null;
    await tick();
    if (next !== null) align(next < map.blocks.length ? next : 0);
    else if (scroller) scrollTop = scroller.scrollTop;
  }

  /** Point de la zone, depuis son haut, où reste le rang saisi dans la bande. */
  let held = 0;

  function grab(row: number) {
    held = map.topOf(row) - scrollTop;
    if (held >= 0 && held <= viewHeight) return;
    held = viewHeight / 2;
    drag(row);
  }

  function drag(row: number) {
    if (!scroller) return;
    scroller.scrollTop = map.topOf(row) - held;
    onscroll();
  }

  function wheel(event: WheelEvent) {
    const unit = [1, LINE, viewHeight][event.deltaMode];
    if (scroller) scroller.scrollTop += event.deltaY * unit;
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
      focusDiff();
      return;
    }
    event.preventDefault();
    onclose();
  }

  function chooseLayout(next: DiffLayout) {
    if (next === layout) return;
    // La ligne en haut de la zone, et ce qui en est déjà passé.
    const row = Math.min(Math.floor(map.rowAt(scrollTop)), rows.length - 1);
    const line = pairs ? (pairs[row]?.before ?? pairs[row]?.after) : shown?.lines[row];
    const passed = scrollTop - map.topOf(row);
    layout = next;
    onlayout?.(next);
    if (!line) return;
    void tick().then(() => {
      const at = pairs
        ? pairs.findIndex(({ before, after }) => before === line || after === line)
        : (shown?.lines.indexOf(line) ?? 0);
      place(at <= 0 ? 0 : map.topOf(at) + passed);
    });
  }

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  /** La zone qui défile, sinon la section : le clavier ne fait défiler que l'élément qui a le focus, ou un de ses parents. */
  function focusDiff() {
    (section?.querySelector<HTMLElement>(".scroller") ?? section)?.focus();
  }

  /** La zone qui défile n'arrive qu'avec le diff lu : elle reprend le focus de la section, jamais celui d'un autre élément. */
  function takeFocus(node: HTMLElement) {
    if (document.activeElement === section) node.focus();
  }

  // Un autre diff peut remplacer la zone qui défile, ou la retirer : si elle avait le focus, il reste dans le diff.
  $effect.pre(() => {
    void loaded;
    void folded;
    const focused = document.activeElement;
    if (!focused?.matches(".scroller") || !section?.contains(focused)) return;
    void tick().then(() => {
      if (!focused.isConnected) focusDiff();
    });
  });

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

  /** Stage ou Unstage du bloc de ce rang : ses lignes sont toutes modifiées et se suivent. */
  function runBlock(i: number, event: MouseEvent) {
    const { start, end } = map.blocks[i];
    void run(
      Array.from({ length: end - start }, (_, k) => start + k),
      event,
      i,
    );
  }

  /** Diff affiché au premier clic de la série en cours (double-clic). */
  let clicked = "";

  async function run(lines: number[] | null, event: MouseEvent, block: number | null = null) {
    // La suite d'un double-clic tombe sur le fichier qui a pris la place du premier : elle ne le vise pas.
    if (event.detail <= 1) clicked = opened;
    else if (clicked !== opened) return;
    if (!apply || busy) return;
    busy = true;
    treated = block;
    actionError = null;
    const key = opened;
    const before = revision;
    try {
      await apply({ file: file.path, lines });
      // Liste vide : le diff s'est fermé.
      if (!section) return;
      if (opened !== key) {
        // Un autre fichier est ouvert : rien à relire ni à dire ici. Le bouton pressé disparaît le temps de sa lecture.
        await tick();
        if (document.activeElement === document.body) focusDiff();
        return;
      }
      selected = [];
      anchor = null;
      // Le parent a déjà publié le nouvel arbre : la relecture est lancée par `revision`.
      if (revision === before) reloads++;
    } catch (e) {
      if (!section || opened !== key) return;
      treated = null;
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

<section
  class="diff"
  aria-label="File diff"
  tabindex="-1"
  style:--line="{LINE}px"
  style:--bar="{BAR}px"
  bind:this={section}
  use:focusOnMount
>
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
            onclick={(e) => run(selected, e)}
          >
            {@render verbIcon()}{verb} selected lines
          </button>
        {/if}
        <button type="button" class="control primary" disabled={busy} onclick={(e) => run(null, e)}>
          {@render verbIcon()}{verb} file
        </button>
      {/if}
      {#if map.blocks.length > 0}
        <span class={["pager", { beside: !working }]}>
          <button
            type="button"
            class="control icon"
            aria-label="Previous hunk"
            disabled={around.previous < 0}
            onclick={() => align(around.previous)}
          >
            <ChevronUp size={16} strokeWidth={1.8} />
          </button>
          <span class="position" aria-live="polite">
            Hunk {around.current + 1} / {map.blocks.length}
          </span>
          <button
            type="button"
            class="control icon"
            aria-label="Next hunk"
            disabled={around.next >= map.blocks.length}
            onclick={() => align(around.next)}
          >
            <ChevronDown size={16} strokeWidth={1.8} />
          </button>
        </span>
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
    {:else if working && map.blocks.length === 0}
      <p class="notice">No more changes in this file</p>
    {:else}
      {@const all = diff.lines}
      <div class="body">
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="scroller"
          role="group"
          aria-label="Diff content"
          tabindex="0"
          use:openScroller
          use:takeFocus
          {onscroll}
        >
          {#if working}
            <div class="pane" data-layout="unified">
              {#each all as line, i (i)}
                {@const block = starts.get(i)}
                {#if block !== undefined}
                  <div class="hunk bar">
                    <span>Hunk {block + 1} / {map.blocks.length}</span>
                    <button
                      type="button"
                      class="control"
                      disabled={busy || wholeFileOnly}
                      onclick={(e) => runBlock(block, e)}
                    >
                      {@render verbIcon()}{verb} hunk
                    </button>
                  </div>
                {/if}
                <div
                  class="ln unified work"
                  use:watchRow={i}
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
          {:else if !pairs}
            <div class="pane" data-layout="unified">
              {#each all as line, i (i)}
                <div class="ln unified" data-kind={line.kind} use:watchRow={i}>
                  <span class="n">{line.oldNumber ?? ""}</span>
                  <span class="n">{line.newNumber ?? ""}</span>
                  <span class="mark">{MARKS[line.kind]}</span>
                  {@render text(line, i, line.kind === "removed" ? "before" : "after")}
                </div>
              {/each}
            </div>
          {:else}
            <div class="split">
              {#if diff.status !== "added"}
                <div class="pane" data-side="before">
                  <div class="lines">
                    <div class="hunk">
                      {diff.status === "deleted" ? "deleted" : side(parent, "before")}
                    </div>
                    {#each pairs as row, i (i)}
                      {#if row.before}
                        <div class="ln" data-kind={row.before.kind} use:watchRow={i}>
                          <span class="n">{row.before.oldNumber ?? ""}</span>
                          <span class="mark">{MARKS[row.before.kind]}</span>
                          {@render text(row.before, i, "before")}
                        </div>
                      {:else}
                        <div class="ln filler" aria-hidden="true" use:watchRow={i}></div>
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
                    {#each pairs as row, i (i)}
                      {#if row.after}
                        <div class="ln" data-kind={row.after.kind} use:watchRow={i}>
                          <span class="n">{row.after.newNumber ?? ""}</span>
                          <span class="mark">{MARKS[row.after.kind]}</span>
                          {@render text(row.after, i, "after")}
                        </div>
                      {:else}
                        <div class="ln filler" aria-hidden="true" use:watchRow={i}></div>
                      {/if}
                    {/each}
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        </div>
        {#if rows.length > 0}
          <DiffOverview
            total={rows.length}
            marks={(height) => marksOf(rows, height)}
            from={map.rowAt(scrollTop)}
            to={map.rowAt(scrollTop + viewHeight)}
            ongrab={grab}
            ondrag={drag}
            onwheel={wheel}
          />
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

  /* « File i / n » et « Hunk i / n » l'un sous l'autre : même largeur, jusqu'à « Hunk 9999 / 9999 », et à gauche du choix d'affichage (mode commit). */
  .position {
    min-width: 96px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .pager.beside {
    margin-right: 72px;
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

  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .scroller {
    flex: 1;
    min-width: 0;
    /* Un Stage hunk retire des barres au-dessus : le navigateur ne doit pas déplacer le défilement pour les compenser. */
    overflow-anchor: none;
    /* Une ligne trop longue défile ici, dans les deux sens ; la largeur de la zone ne dépend jamais de son contenu. */
    overflow: auto;
    container-type: inline-size;
  }

  /* À l'intérieur : la zone touche les panneaux voisins et le bas de la fenêtre. */
  .scroller:focus-visible {
    outline-offset: -2px;
  }

  /* La barre d'un bloc, positionnée, se peint sur ce contour : elle en porte sa part. */
  .scroller:focus-visible .hunk.bar {
    box-shadow:
      inset 2px 0 var(--focus),
      inset -2px 0 var(--focus);
  }

  /* La bande d'aperçu remplace la barre verticale ; la barre horizontale reste, dessinée ici puisque l'autre l'est. */
  .scroller::-webkit-scrollbar {
    width: 0;
    height: 12px;
  }

  .scroller::-webkit-scrollbar-thumb {
    border: 3px solid transparent;
    border-radius: 6px;
    background: var(--border-strong) content-box;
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

  /* Hauteurs fixes : `diffMap` calcule avec elles la place de chaque ligne. */
  .hunk {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--bar);
    padding: 0 12px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
    color: var(--muted);
  }

  .ln {
    display: grid;
    grid-template-columns: 48px 16px 1fr;
    height: var(--line);
    line-height: var(--line);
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
    width: 100cqi;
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

  .ln.filler {
    background: var(--surface-raised);
  }
</style>
