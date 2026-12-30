<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import CheckCheck from "@lucide/svelte/icons/check-check";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Merge from "@lucide/svelte/icons/merge";
  import { onMount, tick, untrack } from "svelte";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import FilePath from "./FilePath.svelte";
  import type {
    ConflictContentView,
    ConflictSideView,
    KeepView,
    NonMergeableView,
  } from "../bindings";
  import {
    blockCounter,
    conflictLines,
    hasMarkers,
    parseBlocks,
    remainingRanks,
    restoreEndings,
    sideStarts,
    takeAll,
    takeBlock,
    type Side,
  } from "../conflictBlocks";
  import { keepTextSelection } from "../keepTextSelection";
  import { nearRows } from "../nearRows.svelte";
  import { colorize, languageOf, lineParts, type Spans } from "../syntax";

  let {
    file,
    content,
    ours,
    theirs,
    oursLane,
    theirsLane,
    busy = false,
    kind = null,
    onresolve,
    onkeep,
  }: {
    file: string;
    content: ConflictContentView;
    /** Pourquoi le fichier n'est pas fusionnable (sans Result) ; `null` s'il l'est. */
    kind?: NonMergeableView | null;
    /** Keep ours, Keep theirs ou Delete : le fichier entier, pour un fichier non fusionnable. */
    onkeep?: (keep: KeepView) => void;
    /** Branche courante : nom et SHA abrégé. */
    ours: ConflictSideView;
    /** Branche fusionnée : nom et SHA abrégé. */
    theirs: ConflictSideView;
    /** Indice de lane de chaque branche (0 à 5), qui teinte son volet. */
    oursLane: number;
    theirsLane: number;
    busy?: boolean;
    /** Mark as resolved : le contenu de Result, tel qu'il sera écrit. */
    onresolve: (result: string) => void;
  } = $props();

  // Le parent remonte ce composant (`{#key file}`) à chaque fichier : l'état part du contenu reçu.
  // Un `textarea` rend ses fins de ligne en `\n` : à l'écriture, chaque ligne retrouve celle qu'elle avait.
  const original = untrack(() => content.result.replace(/\r\n/g, "\n"));
  let text = $state(original);
  /** Rangs (depuis 0, dans le fichier d'origine) des blocs qui restent à faire, dans l'ordre du texte. */
  let pending: number[] = $state(
    Array.from({ length: untrack(() => parseBlocks(text).length) }, (_, i) => i),
  );
  const total = untrack(() => pending.length);
  let current = $state(0);
  let lastRank = $state(1);
  let box: HTMLTextAreaElement | undefined = $state();
  let oursEl: HTMLElement | undefined = $state();
  let theirsEl: HTMLElement | undefined = $state();

  const blocks = $derived(parseBlocks(text));
  const markers = $derived(hasMarkers(text));
  const index = $derived(Math.min(current, Math.max(blocks.length - 1, 0)));
  const counter = $derived(
    markers && blocks.length === 0 ? "Marker lines remain" : blockCounter(total, pending),
  );
  /** Numéro d'origine du bloc courant ; quand plus aucun ne reste, le dernier rang montré. */
  const rank = $derived(blocks.length === 0 ? lastRank : (pending[index] ?? index) + 1);
  const lane = (i: number) => (Math.max(0, Math.floor(i)) % 6) + 1;
  const plain = (side: "ours" | "theirs") => content[side].replace(/\r\n/g, "\n");
  /** Texte des lignes d'un volet. */
  function linesOf(side: "ours" | "theirs") {
    const lines = plain(side).split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    return lines;
  }
  /** Lignes d'un volet, avec celles des blocs à faire marquées. */
  function rows(side: "ours" | "theirs") {
    const lit = conflictLines(plain(side), original, side, pending);
    return linesOf(side).map((line, i) => ({ line, lit: lit.has(i) }));
  }

  /** Une version de plus de lignes reste en texte uni, comme un diff de cette taille. */
  const LINE_LIMIT = 5000;
  let sidesEl: HTMLElement | undefined = $state();
  type Colors = { ours: Spans[]; theirs: Spans[] };
  /** Couleurs reçues pour chaque ligne d'Ours et de Theirs ; `null` : texte uni. Un nouvel objet à chaque lot reçu. */
  let syntax: Colors | null = $state.raw(null);
  const nearOurs = nearRows(() => sidesEl, "pre");
  const nearTheirs = nearRows(() => sidesEl, "pre");

  // Le texte est déjà affiché : ses couleurs arrivent ensuite, par lots. Le Worker lit un diff : Ours y est l'ancienne
  // version, Theirs la nouvelle, sans ligne commune, et chacune se colore d'après elle seule.
  $effect(() => {
    syntax = null;
    const language = content.mergeable ? languageOf(file) : null;
    if (!language) return;
    const [ours, theirs] = (["ours", "theirs"] as const).map((side) => {
      const lines = linesOf(side);
      return lines.length > LINE_LIMIT ? [] : lines;
    });
    const received: Colors = { ours: [], theirs: [] };
    return colorize(
      language,
      [
        ...ours.map((text) => ({ kind: "removed" as const, text })),
        ...theirs.map((text) => ({ kind: "added" as const, text })),
      ],
      (colored) => {
        for (const { before, after } of colored ?? []) {
          if (before) received.ours.push(before);
          if (after) received.theirs.push(after);
        }
        keepTextSelection(sidesEl, () => (syntax = colored && { ...received }));
      },
    );
  });

  /** Lignes de contexte au-dessus d'un bloc aligné. */
  const CONTEXT = 3;
  /** Défilement que chaque zone a reçu du code (et dont l'événement `scroll` doit être ignoré). */
  const echo = new WeakMap<HTMLElement, number>();
  const zones = () => [oursEl, theirsEl, box].filter((z): z is HTMLElement => z !== undefined);

  function setTop(zone: HTMLElement, top: number) {
    if (zone.scrollTop === top) return;
    zone.scrollTop = top;
    echo.set(zone, zone.scrollTop);
  }

  /** Une zone défile (molette, barre, clavier) : les deux autres la suivent, sans rebond. */
  function follow(zone: HTMLElement) {
    if (echo.get(zone) === zone.scrollTop) {
      echo.delete(zone);
      return;
    }
    echo.delete(zone);
    for (const other of zones()) if (other !== zone) setTop(other, zone.scrollTop);
  }

  /** Aligne Ours, Theirs et Result sur le bloc `i` : 3 lignes de contexte au-dessus (ligne 1 au plus haut). */
  function align(i: number, caret = false) {
    const block = parseBlocks(text)[i];
    if (!block || !box) return;
    const height = parseFloat(getComputedStyle(box).lineHeight);
    if (!Number.isFinite(height)) return;
    const top = (line: number | null | undefined) => Math.max(0, (line ?? 0) - CONTEXT) * height;
    const origin = pending[i] ?? i;
    if (caret) {
      const offset = text
        .split("\n")
        .slice(0, block.start)
        .reduce((n, l) => n + l.length + 1, 0);
      box.setSelectionRange(offset, offset);
    }
    setTop(box, top(block.start));
    if (oursEl) setTop(oursEl, top(starts("ours")[origin] ?? block.start));
    if (theirsEl) setTop(theirsEl, top(starts("theirs")[origin] ?? block.start));
  }

  function starts(side: "ours" | "theirs") {
    return sideStarts(plain(side), original, side);
  }

  onMount(() => {
    if (blocks.length > 0) align(0);
  });

  function go(delta: number) {
    if (blocks.length === 0) return;
    current = (index + delta + blocks.length) % blocks.length;
    align(current, true);
  }

  /** Édité au clavier depuis le dernier Take this block (ou l'ouverture) : le Take suivant ne défile pas. */
  let typed = false;

  function take(side: Side) {
    if (blocks.length === 0) return;
    lastRank = rank;
    const taken = index;
    text = takeBlock(text, taken, side);
    pending = pending.filter((_, k) => k !== taken);
    const left = pending.length;
    // Premier bloc encore en conflit sous le bloc pris, sinon le premier du fichier.
    current = taken < left ? taken : 0;
    const still = typed;
    typed = false;
    if (left > 0 && !still) tick().then(() => align(current));
  }

  function takeEvery(side: "ours" | "theirs") {
    if (blocks.length > 0) lastRank = (pending[pending.length - 1] ?? total - 1) + 1;
    text = takeAll(text, side);
    pending = [];
  }

  function edited() {
    typed = true;
    const count = parseBlocks(text).length;
    if (pending.length > count) {
      const kept = remainingRanks(text, original, pending);
      if (kept.length === 0) lastRank = (pending[pending.length - 1] ?? 0) + 1;
      pending = kept;
    }
  }

  /** Libellés lisibles sans la couleur. */
  const KIND_LABEL: Record<NonMergeableView, string> = {
    binary: "binary file",
    deletedOnOneSide: "deleted on one side",
    renamed: "renamed",
  };
  const resolvable = $derived(content.mergeable && !markers && !busy);
</script>

<!-- Sans espace ni retour à la ligne entre les balises : le texte copié est exactement celui des lignes. -->
<!-- prettier-ignore -->
{#snippet code(side: "ours" | "theirs", { isNear, watchRow }: ReturnType<typeof nearRows>)}
  <span class="lines">{#each rows(side) as row, i (i)}<span class="ln t" class:hl={row.lit} use:watchRow={i}>{#each lineParts(row.line, undefined, isNear(i) ? syntax?.[side][i] : []) as part, k (k)}{#if part.syntax}<span data-syntax={part.syntax}>{part.text}</span>{:else}{part.text}{/if}{/each}</span>{/each}</span>
{/snippet}

<section class="pane" aria-label={file}>
  {#if !content.mergeable}
    <div class="bar whole">
      <FilePath path={file} />
      <span class="kind">{KIND_LABEL[kind ?? "binary"]}</span>
    </div>
    <p class="notice">No Result to edit : keep one version of the whole file.</p>
    <div class="bar" role="group" aria-label="Keep a version of the whole file">
      <button type="button" class="control" disabled={busy} onclick={() => onkeep?.("ours")}>
        <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />Keep ours
      </button>
      <button type="button" class="control" disabled={busy} onclick={() => onkeep?.("theirs")}>
        <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />Keep theirs
      </button>
      {#if kind === "deletedOnOneSide"}
        <button type="button" class="control" disabled={busy} onclick={() => onkeep?.("delete")}>
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />Delete
        </button>
      {/if}
    </div>
  {:else}
    <div class="bar">
      <span class="file"><FilePath path={file} /></span>
      <button
        type="button"
        class="control icon"
        aria-label="Previous conflict"
        disabled={blocks.length < 2}
        onclick={() => go(-1)}
      >
        <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
      </button><span class="position">Conflict {rank} / {total}</span><button
        type="button"
        class="control icon"
        aria-label="Next conflict"
        disabled={blocks.length < 2}
        onclick={() => go(1)}
      >
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <div class="take" role="group" aria-label="Take this block">
        <button
          type="button"
          class="control"
          disabled={blocks.length === 0}
          onclick={() => take("ours")}
        >
          <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />Take ours
        </button>
        <button
          type="button"
          class="control"
          disabled={blocks.length === 0}
          onclick={() => take("theirs")}
        >
          <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />Take theirs
        </button>
        <button
          type="button"
          class="control"
          disabled={blocks.length === 0}
          onclick={() => take("both")}
        >
          <Merge size={16} strokeWidth={1.8} aria-hidden="true" />Take both
        </button>
      </div>
      <button type="button" class="control" onclick={() => takeEvery("ours")}>
        <CheckCheck size={16} strokeWidth={1.8} aria-hidden="true" />Take all ours
      </button>
      <button type="button" class="control" onclick={() => takeEvery("theirs")}>
        <CheckCheck size={16} strokeWidth={1.8} aria-hidden="true" />Take all theirs
      </button>
    </div>

    <div class="sides" bind:this={sidesEl}>
      <section class="side" aria-label="Ours" data-lane={lane(oursLane)}>
        <h3>Ours · <span class="ref">{ours.name} · {ours.sha}</span></h3>
        <pre bind:this={oursEl} onscroll={() => oursEl && follow(oursEl)}>{@render code(
            "ours",
            nearOurs,
          )}</pre>
      </section>
      <section class="side" aria-label="Theirs" data-lane={lane(theirsLane)}>
        <h3>Theirs · <span class="ref">{theirs.name} · {theirs.sha}</span></h3>
        <pre bind:this={theirsEl} onscroll={() => theirsEl && follow(theirsEl)}>{@render code(
            "theirs",
            nearTheirs,
          )}</pre>
      </section>
    </div>

    <div class="result">
      <div class="band">
        <label for="conflict-result">Result</label>
        <span class="muted">editable · written to the file and staged on “Mark as resolved”</span>
        <span class="grow"></span>
        <span class="counter">{counter}</span>
      </div>
      <textarea
        id="conflict-result"
        aria-label="Result"
        spellcheck="false"
        bind:this={box}
        bind:value={text}
        onscroll={() => box && follow(box)}
        oninput={edited}></textarea>
    </div>

    <div class="bar foot">
      <span class="grow"></span>
      <button
        type="button"
        class="control primary"
        disabled={!resolvable}
        onclick={() => onresolve(restoreEndings(text, content.result))}
      >
        <Check size={16} strokeWidth={1.8} aria-hidden="true" />Mark as resolved
      </button>
    </div>
  {/if}
</section>

<style>
  .pane {
    /* Hauteur de ligne commune à Ours, Theirs et Result : l'alignement des blocs la lit ici. */
    --line: 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .bar.whole {
    flex-wrap: nowrap;
  }

  .take {
    display: inline-flex;
    gap: 4px;
  }

  .grow {
    flex: 1;
  }

  .position,
  .counter,
  .muted {
    font-size: 12px;
    color: var(--muted);
  }

  /* Le chemin prend la place que laissent les boutons ; sous 200 px, ils passent à la ligne. */
  .file {
    flex: 1 1 200px;
    min-width: 0;
  }

  .kind {
    flex: none;
    padding: 1px 8px;
    border: 1px solid var(--warning);
    border-radius: 7px;
    font-size: 12px;
  }

  .band {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
  }

  /*
   * Aussi large que la plus longue ligne : au défilement horizontal, le fond des lignes suit, et la ligne observée par
   * `nearRows` reste dans la zone visible.
   */
  .lines {
    display: block;
    width: max-content;
    min-width: 100%;
  }

  .ln {
    display: block;
    min-height: var(--line);
    padding: 0 4px;
    border-left: 2px solid transparent;
    white-space: pre;
  }

  .ln.hl {
    border-left-color: var(--tint);
    /* Au-delà de 18 %, une couleur de syntaxe passe sous 4,5:1 (`docs/specs/resoudre-les-conflits.md`, CA-29). */
    background: color-mix(in srgb, var(--tint) 18%, transparent);
  }

  .notice {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--warning);
    border-radius: 7px;
    font-size: 13px;
  }

  .control {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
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

  .control.primary {
    background: var(--brand);
    border-color: var(--brand);
    color: var(--on-brand);
  }

  .control:hover:not(:disabled) {
    background: var(--selection);
  }

  .control.primary:hover:not(:disabled) {
    background: var(--brand);
    filter: brightness(1.1);
  }

  .control:disabled {
    color: var(--muted);
    border-color: var(--border);
    background: transparent;
    cursor: default;
  }

  .control:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .sides {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    min-height: 0;
    flex: 1;
  }

  .side {
    --tint: var(--lane-1);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--border);
    border-top: 3px solid var(--tint);
    border-radius: 10px;
    background: var(--surface-raised);
    overflow: hidden;
  }

  .side[data-lane="2"] {
    --tint: var(--lane-2);
  }
  .side[data-lane="3"] {
    --tint: var(--lane-3);
  }
  .side[data-lane="4"] {
    --tint: var(--lane-4);
  }
  .side[data-lane="5"] {
    --tint: var(--lane-5);
  }
  .side[data-lane="6"] {
    --tint: var(--lane-6);
  }

  h3 {
    margin: 0;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 600;
    border-bottom: 1px solid var(--border);
  }

  .ref,
  pre,
  textarea {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  /* Exception à la règle globale (`app.css`) : Ours et Theirs restent sélectionnables et copiables. */
  pre {
    user-select: text;
    -webkit-user-select: text;
    flex: 1;
    margin: 0;
    padding: 6px 10px;
    overflow: auto;
    line-height: var(--line);
  }

  .result {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: 0;
    flex: 1;
  }

  label {
    font-size: 12px;
    font-weight: 600;
  }

  textarea {
    flex: 1;
    min-height: 120px;
    padding: 6px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    line-height: var(--line);
    white-space: pre;
    overflow: auto;
    resize: none;
  }

  .foot {
    padding-top: 2px;
  }
</style>
