<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import CheckCheck from "@lucide/svelte/icons/check-check";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Merge from "@lucide/svelte/icons/merge";
  import { onMount, tick, untrack } from "svelte";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import DiffOverview from "./DiffOverview.svelte";
  import FilePath from "./FilePath.svelte";
  import ReasonTip from "./ReasonTip.svelte";
  import type {
    ConflictContentView,
    ConflictSideView,
    KeepView,
    NonMergeableView,
  } from "../bindings";
  import {
    blockLines,
    conflictLines,
    editDraft,
    hasMarkers,
    isByHand,
    isResolved,
    openDraft,
    parseBlocks,
    restoreEndings,
    sideStarts,
    takeAll,
    takeBlock,
    type Side,
  } from "../conflictBlocks";
  import { markOf, type Mark } from "../diffMap";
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
  /** Result et ses blocs : un nouvel objet à chaque Take et à chaque saisie. */
  let draft = $state.raw(openDraft(original));
  const text = $derived(draft.text);
  const total = untrack(() => draft.blocks.length);
  /** Rang (depuis 0) du bloc courant, celui sur lequel agit Take, parmi tous les blocs du fichier. */
  let current = $state(0);
  let box: HTMLTextAreaElement | undefined = $state();
  let oursEl: HTMLElement | undefined = $state();
  let theirsEl: HTMLElement | undefined = $state();

  const markers = $derived(hasMarkers(text));
  /** Il ne reste que des lignes de marqueur isolées : aucun bloc entier. */
  const stray = $derived(markers && parseBlocks(text).length === 0);
  /** Rangs des blocs à résoudre. En texte : une saisie qui n'en change aucun ne fait pas relire Ours et Theirs. */
  const todo = $derived(
    draft.blocks.flatMap((block, i) => (isResolved(text, block) ? [] : [i])).join(" "),
  );
  const pending = $derived(todo === "" ? [] : todo.split(" ").map(Number));
  const resolved = $derived(!pending.includes(current));
  const byHand = $derived(total > 0 && isByHand(text, draft.blocks[current]));
  const lines = $derived(blockLines(draft));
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
    if (zone === box) look();
    if (echo.get(zone) === zone.scrollTop) {
      echo.delete(zone);
      return;
    }
    echo.delete(zone);
    for (const other of zones()) if (other !== zone) setTop(other, zone.scrollTop);
  }

  /** Hauteur d'une ligne, en px ; 0 si la page ne la donne pas (tests). */
  function lineHeight() {
    return (box && parseFloat(getComputedStyle(box).lineHeight)) || 0;
  }

  /** Partie affichée de Result, en rangs de ligne : le cadre de la bande d'aperçu. */
  let view = $state.raw({ from: 0, to: 0 });

  function look() {
    const height = lineHeight();
    if (!box || !height) return;
    view = { from: box.scrollTop / height, to: (box.scrollTop + box.clientHeight) / height };
  }

  // Un texte plus court peut ramener le défilement à sa limite.
  $effect(() => {
    void draft;
    look();
  });

  function watchHeight(node: HTMLElement) {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(look);
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  /** Aligne Ours, Theirs et Result sur le bloc `i` : 3 lignes de contexte au-dessus (ligne 1 au plus haut). */
  function align(i: number) {
    const block = lines[i];
    const height = lineHeight();
    if (!block || !box || !height) return;
    const top = (line: number | null | undefined) => Math.max(0, (line ?? 0) - CONTEXT) * height;
    setTop(box, top(block.start));
    if (oursEl) setTop(oursEl, top(starts("ours")[i] ?? block.start));
    if (theirsEl) setTop(theirsEl, top(starts("theirs")[i] ?? block.start));
    look();
  }

  function starts(side: "ours" | "theirs") {
    return sideStarts(plain(side), original, side);
  }

  onMount(() => align(0));

  /** Une flèche, ou un clic sur la marque du bloc dans la bande. */
  function go(i: number) {
    if (!draft.blocks[i]) return;
    current = i;
    const { from } = draft.blocks[i];
    box?.setSelectionRange(from, from);
    align(i);
  }

  /** Édité au clavier depuis le dernier Take this block (ou l'ouverture) : le Take suivant ne défile pas. */
  let typed = false;

  function take(side: Side) {
    if (total === 0 || byHand) return;
    draft = takeBlock(draft, current, side);
    const still = typed;
    typed = false;
    // Premier bloc encore à résoudre sous le bloc pris, sinon le premier du fichier.
    const next = pending.find((i) => i > current) ?? pending[0];
    if (next === undefined) return;
    current = next;
    if (!still) tick().then(() => align(next));
  }

  function edited(event: Event & { currentTarget: HTMLTextAreaElement }) {
    typed = true;
    const { value, selectionEnd } = event.currentTarget;
    draft = editDraft(draft, value, selectionEnd);
  }

  /** Marques de la bande : les blocs à résoudre se peignent sur les autres. */
  function marks(height: number) {
    const out: { resolved: Mark[]; todo: Mark[] } = { resolved: [], todo: [] };
    lines.forEach(({ start, end }, block) => {
      const kind = pending.includes(block) ? "todo" : "resolved";
      out[kind].push({ ...markOf(start, end, lineCount, height), block });
    });
    return out;
  }
  const lineCount = $derived(text.split("\n").length);

  /** Lignes entre le haut de la partie affichée et le rang saisi dans la bande. */
  let held = 0;

  function grab(row: number) {
    held = row - view.from;
    if (held >= 0 && row <= view.to) return;
    held = (view.to - view.from) / 2;
    drag(row);
  }

  function drag(row: number) {
    if (!box) return;
    box.scrollTop = (row - held) * lineHeight();
    follow(box);
  }

  function wheel(event: WheelEvent) {
    if (!box) return;
    box.scrollTop += event.deltaY * [1, lineHeight(), box.clientHeight][event.deltaMode];
    follow(box);
  }

  const TAKES = [
    { side: "ours", label: "Take ours", Icon: ArrowLeft },
    { side: "theirs", label: "Take theirs", Icon: ArrowRight },
    { side: "both", label: "Take both", Icon: Merge },
  ] as const;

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
      {#if total > 0}
        <!-- `aria-disabled` : la flèche qui atteint une extrémité garde le focus. -->
        <span class="pager">
          <button
            type="button"
            class="control icon"
            aria-label="Previous conflict"
            aria-disabled={current === 0}
            onclick={() => go(current - 1)}
          >
            <ChevronUp size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span class="position" aria-live="polite" aria-atomic="true">
            {#if resolved}<Check
                class="check"
                size={14}
                strokeWidth={2.4}
                role="img"
                aria-label="resolved"
              />{/if}
            Conflict {current + 1} / {total}
          </span>
          <button
            type="button"
            class="control icon"
            aria-label="Next conflict"
            aria-disabled={current === total - 1}
            onclick={() => go(current + 1)}
          >
            <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </span>
        <span class="progress">{total - pending.length} / {total} resolved</span>
      {/if}
      <div class="take" role="group" aria-label="Take this block">
        {#each TAKES as { side, label, Icon } (side)}
          <ReasonTip reason={byHand ? "Edited by hand in Result." : null} placement="below">
            {#snippet children(tip)}
              <button
                type="button"
                class="control"
                aria-disabled={byHand || total === 0}
                {...tip}
                onclick={() => take(side)}
              >
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" />{label}
              </button>
            {/snippet}
          </ReasonTip>
        {/each}
      </div>
      <button type="button" class="control" onclick={() => (draft = takeAll(draft, "ours"))}>
        <CheckCheck size={16} strokeWidth={1.8} aria-hidden="true" />Take all ours
      </button>
      <button type="button" class="control" onclick={() => (draft = takeAll(draft, "theirs"))}>
        <CheckCheck size={16} strokeWidth={1.8} aria-hidden="true" />Take all theirs
      </button>
    </div>

    <div class="zones">
      <div class="texts">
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
            <span class="muted">
              editable · written to the file and staged on “Mark as resolved”
            </span>
            <span class="grow"></span>
            {#if stray}<span class="muted">Marker lines remain</span>{/if}
          </div>
          <textarea
            id="conflict-result"
            aria-label="Result"
            spellcheck="false"
            bind:this={box}
            value={text}
            use:watchHeight
            onscroll={() => box && follow(box)}
            oninput={edited}></textarea>
        </div>
      </div>
      <DiffOverview
        total={lineCount}
        {marks}
        from={view.from}
        to={Math.min(view.to, lineCount)}
        ongrab={grab}
        ondrag={drag}
        onpick={go}
        onwheel={wheel}
      />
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
  .progress,
  .muted {
    font-size: 12px;
    color: var(--muted);
  }

  .pager {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  /* Assez large pour « ✓ Conflict 99 / 99 » : la coche ne déplace pas les flèches. */
  .position {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 104px;
  }

  .position :global(.check) {
    color: var(--success);
  }

  .position,
  .progress {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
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

  .control:hover:not(:disabled, [aria-disabled="true"]) {
    background: var(--selection);
  }

  .control.primary:hover:not(:disabled) {
    background: var(--brand);
    filter: brightness(1.1);
  }

  .control:disabled,
  .control[aria-disabled="true"] {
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

  /* La bande d'aperçu longe Ours / Theirs et Result sur toute leur hauteur. */
  .zones {
    display: flex;
    gap: 6px;
    flex: 1;
    min-height: 0;
  }

  .texts {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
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

  /* Elle remplace les barres verticales ; les barres horizontales restent, dessinées ici puisque les autres le sont. */
  pre::-webkit-scrollbar,
  textarea::-webkit-scrollbar {
    width: 0;
    height: 12px;
  }

  pre::-webkit-scrollbar-thumb,
  textarea::-webkit-scrollbar-thumb {
    border: 3px solid transparent;
    border-radius: 6px;
    background: var(--border-strong) content-box;
  }

  .foot {
    padding-top: 2px;
  }
</style>
