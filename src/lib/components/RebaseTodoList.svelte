<script lang="ts">
  import { tick } from "svelte";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import {
    ACTION_KEYS,
    REBASE_ACTIONS,
    combinedMessage,
    groupsOf,
    hasSquash,
    isIndented,
    moveLine,
    setAction,
    setCombined,
    setNewMessage,
    swapLines,
    type RebaseAction,
    type RebaseState,
  } from "../rebasePlan";
  import { withEmoji } from "../gitmoji";

  /**
   * Actions du rebase, du plus ancien commit (en haut) au plus récent. Le parent garde l'état : `plan` et la ligne
   * `selected` ; chaque geste lui rend un nouvel état par `onchange`. Une ligne se glisse avec les événements
   * `pointer*`, jamais `draggable` ni `drag*` : ceux-ci ne fonctionnent pas dans Tauri sous Windows.
   */
  let {
    plan,
    selected,
    onchange,
    onselect,
  }: {
    plan: RebaseState;
    /** Identifiant de la ligne sélectionnée. */
    selected: string | null;
    onchange: (next: RebaseState) => void;
    onselect: (id: string) => void;
  } = $props();

  const groups = $derived(groupsOf(plan));
  /** Groupes à message combiné, par identifiant de leur dernière ligne : le champ s'affiche sous elle. */
  const combinedAfter = $derived(
    new Map(
      groups
        .filter(hasSquash)
        .map((g) => [(g.members[g.members.length - 1] ?? g.head).id, g] as const),
    ),
  );

  let listEl: HTMLElement | undefined = $state();

  const rowId = (target: EventTarget | null) =>
    (target as HTMLElement | null)?.closest<HTMLElement>("[data-id]")?.dataset.id ?? null;

  /** Un geste qui réordonne : le focus reste sur l'élément qui l'avait (un déplacement du nœud peut le perdre). */
  async function keepFocus(run: () => void) {
    const active = document.activeElement as HTMLElement | null;
    run();
    await tick();
    if (active?.isConnected && document.activeElement !== active) active.focus();
  }

  function move(id: string, delta: -1 | 1) {
    if (selected !== id) onselect(id);
    void keepFocus(() => onchange(swapLines(plan, id, delta)));
  }

  function focusRow(id: string, options?: { preventScroll: boolean }) {
    listEl?.querySelector<HTMLElement>(`[data-id="${id}"] .pick`)?.focus(options);
  }

  /** Le focus entre dans une ligne : elle est sélectionnée. */
  function onfocusin(event: FocusEvent) {
    const id = rowId(event.target);
    if (id !== null && id !== selected) onselect(id);
  }

  /** Déplacement de la souris, en pixels, à partir duquel un appui devient un glisser. */
  const DRAG_THRESHOLD = 4;
  /** Hauteur de la bande, en haut et en bas de la zone visible, où le glisser fait défiler la liste. */
  const SCROLL_EDGE = 40;
  /** Vitesse du défilement, en pixels par seconde : à l'entrée de la bande, puis au bord de la zone et au-delà. */
  const SCROLL_SPEED = { min: 120, max: 900 };

  /** Trait d'insertion, en pixels : son épaisseur, et la distance de son bord extérieur à la ligne qui le porte. */
  const LINE = { height: 2, offset: 3 };

  /** Bouton de la souris enfoncé sur une ligne, pas encore glissée. */
  let press: { id: string; x: number; y: number; target: Element } | null = null;
  /** Glisser en cours : la ligne prise, la souris, et la place visée (`slot`), ou `null` si lâcher ne change rien. */
  let drag: { id: string; x: number; y: number; slot: number | null } | null = $state(null);
  /** Décalage vertical du trait d'insertion, en pixels, qui le garde dans la zone visible. */
  let lineShift = $state(0);
  let frame = 0;

  /** Le conteneur qui fait défiler la liste. */
  function scroller(): HTMLElement | null {
    let el = listEl?.parentElement ?? null;
    while (el !== null && !["auto", "scroll"].includes(getComputedStyle(el).overflowY)) {
      el = el.parentElement;
    }
    return el;
  }

  /**
   * Place visée par la souris : `k`, avant la ligne `k` ; le nombre de lignes, après la dernière. `null` hors de la
   * partie visible de la liste, et contre la ligne prise, qui resterait où elle est.
   */
  function slotAt(id: string, x: number, y: number): number | null {
    if (listEl === undefined) return null;
    const box = listEl.getBoundingClientRect();
    const zone = scroller()?.getBoundingClientRect() ?? box;
    const top = Math.max(box.top, zone.top);
    const bottom = Math.min(box.bottom, zone.bottom);
    if (x < box.left || x > box.right || y < top || y > bottom) return null;
    const slot = [...listEl.children].filter((row) => {
      const { top, height } = row.getBoundingClientRect();
      return top + height / 2 < y;
    }).length;
    const from = plan.lines.findIndex((l) => l.id === id);
    return slot === from || slot === from + 1 ? null : slot;
  }

  /** Tient à jour la place visée et le trait, d'après la souris et le défilement. */
  function aim() {
    if (drag === null) return;
    drag.slot = slotAt(drag.id, drag.x, drag.y);
    lineShift = drag.slot === null ? 0 : shiftAt(drag.slot);
  }

  /**
   * De combien ramener le trait de la place `slot` dans la zone visible : une ligne haute coupée par un bord a sa place
   * voisine hors de l'écran, et un lâcher qui déplace la ligne doit toujours être annoncé.
   */
  function shiftAt(slot: number): number {
    const zone = scroller()?.getBoundingClientRect();
    const rows = listEl?.children;
    if (zone === undefined || rows === undefined) return 0;
    const top =
      slot < rows.length
        ? rows[slot].getBoundingClientRect().top - LINE.offset
        : rows[rows.length - 1].getBoundingClientRect().bottom + LINE.offset - LINE.height;
    return Math.min(Math.max(top, zone.top), zone.bottom - LINE.height) - top;
  }

  /** Défile tant que la souris reste près d'un bord, même immobile, et tient la place visée à jour. */
  function autoScroll(last: number) {
    frame = requestAnimationFrame((now) => {
      if (drag === null) return;
      const zone = scroller();
      if (zone !== null) {
        const { top, bottom } = zone.getBoundingClientRect();
        const up = top + SCROLL_EDGE - drag.y;
        const down = drag.y - (bottom - SCROLL_EDGE);
        const depth = Math.min(Math.max(up, down) / SCROLL_EDGE, 1);
        if (depth > 0) {
          const speed = SCROLL_SPEED.min + depth * (SCROLL_SPEED.max - SCROLL_SPEED.min);
          // Au moins un pixel : une fraction serait perdue à chaque image.
          const step = Math.max(1, Math.round((speed * Math.max(0, now - last)) / 1000));
          zone.scrollTop += up > down ? -step : step;
        }
      }
      aim();
      autoScroll(now);
    });
  }

  /** Côté de la ligne `i` qui porte le trait d'insertion. */
  function insertAt(i: number): "before" | "after" | undefined {
    if (drag === null || drag.slot === null) return undefined;
    if (drag.slot === i) return "before";
    return drag.slot === plan.lines.length && i === plan.lines.length - 1 ? "after" : undefined;
  }

  function endDrag() {
    press = null;
    drag = null;
    cancelAnimationFrame(frame);
  }

  $effect(() => endDrag);

  function onpointerdown(event: PointerEvent) {
    // Au doigt, le geste reste le défilement de la page.
    if (event.button !== 0 || event.pointerType === "touch") return;
    const target = event.target as Element;
    const id = rowId(target);
    if (id === null || target.closest(".move, .action, textarea") !== null) return;
    press = { id, x: event.clientX, y: event.clientY, target };
  }

  function onpointermove(event: PointerEvent) {
    if (press === null && drag === null) return;
    // Bouton relâché sans que la fenêtre l'ait su : le geste est abandonné.
    if ((event.buttons & 1) === 0) {
      endDrag();
      return;
    }
    const { clientX: x, clientY: y } = event;
    if (press !== null) {
      if (Math.hypot(x - press.x, y - press.y) < DRAG_THRESHOLD) return;
      const { id } = press;
      press = null;
      // La liste, et non la ligne, capture la souris : aucun contrôle ne reçoit de clic au lâcher.
      listEl?.setPointerCapture(event.pointerId);
      focusRow(id, { preventScroll: true });
      drag = { id, x, y, slot: null };
      autoScroll(performance.now());
    }
    if (drag !== null) {
      drag.x = x;
      drag.y = y;
      aim();
    }
  }

  function onpointerup(event: PointerEvent) {
    if (event.button !== 0) return;
    if (press !== null) {
      // Un clic simple. Sur la légende d'un message, il garde son sens : le champ prend le focus.
      const { id, target } = press;
      endDrag();
      if (target.closest("label") === null) {
        onselect(id);
        focusRow(id, { preventScroll: true });
      }
      return;
    }
    if (drag === null) return;
    const { id } = drag;
    const slot = slotAt(id, event.clientX, event.clientY);
    endDrag();
    if (slot === null) return;
    const from = plan.lines.findIndex((l) => l.id === id);
    onselect(id);
    void keepFocus(() => onchange(moveLine(plan, id, slot > from ? slot - 1 : slot)));
  }

  /**
   * Avant tout autre gestionnaire de la fenêtre : pendant un glisser, Échap l'annule et aucune touche ne change la
   * liste ni ne quitte l'écran. Échap gardé enfoncé se répète après l'annulation : ces répétitions sont ignorées.
   */
  function onkeydowncapture(event: KeyboardEvent) {
    const escape = event.key === "Escape";
    if (drag === null && !(escape && event.repeat)) return;
    event.preventDefault();
    event.stopPropagation();
    if (escape) endDrag();
  }

  /** Aucun texte n'est surligné par le geste, même au-dessus d'un champ de message. */
  function onselectstart(event: Event) {
    if (press !== null || drag !== null) event.preventDefault();
  }

  function onkeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    // Dans un champ de message ou un menu d'action, les touches gardent leur sens.
    if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    const id = rowId(target) ?? selected;
    if (id === null) return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const delta = event.key === "ArrowUp" ? -1 : 1;
      if (event.altKey) {
        move(id, delta);
        return;
      }
      const next = plan.lines[plan.lines.findIndex((l) => l.id === id) + delta];
      if (next !== undefined) {
        onselect(next.id);
        focusRow(next.id);
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = ACTION_KEYS[event.key.toLowerCase()];
    if (action !== undefined) {
      event.preventDefault();
      if (selected !== id) onselect(id);
      onchange(setAction(plan, id, action));
    }
  }
</script>

<svelte:window {onpointermove} {onpointerup} onpointercancel={endDrag} {onkeydowncapture} />
<svelte:document {onselectstart} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<ul
  class="todo"
  class:grabbing={drag !== null}
  aria-label="Commits to rebase"
  bind:this={listEl}
  {onkeydown}
  {onfocusin}
  {onpointerdown}
  onlostpointercapture={endDrag}
  style:--line-height="{LINE.height}px"
  style:--line-offset="{-LINE.offset}px"
  style:--line-shift="{lineShift}px"
>
  {#each plan.lines as line, i (line.id)}
    {@const combined = combinedAfter.get(line.id)}
    {@const summary = withEmoji(line.summary)}
    <li
      class="row"
      class:selected={selected === line.id}
      class:dragging={drag?.id === line.id}
      data-id={line.id}
      data-action={line.action}
      data-indented={isIndented(plan, line.id) ? "" : undefined}
      data-insert={insertAt(i)}
    >
      <div class="line">
        <span class="moves">
          <button
            type="button"
            class="move"
            aria-label="Move {summary} up"
            disabled={i === 0}
            onclick={() => move(line.id, -1)}
          >
            <ArrowUp size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="move"
            aria-label="Move {summary} down"
            disabled={i === plan.lines.length - 1}
            onclick={() => move(line.id, 1)}
          >
            <ArrowDown size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </span>
        <select
          class="action"
          data-action={line.action}
          aria-label="Action for {summary}"
          value={line.action}
          onchange={(event) => {
            if (selected !== line.id) onselect(line.id);
            onchange(setAction(plan, line.id, event.currentTarget.value as RebaseAction));
          }}
        >
          {#each REBASE_ACTIONS as action (action)}
            <option value={action}>{action}</option>
          {/each}
        </select>
        <button
          type="button"
          class="pick"
          aria-current={selected === line.id ? "true" : undefined}
          onclick={() => onselect(line.id)}
        >
          <span class="node" aria-hidden="true">{line.initials}</span>
          <span class="summary" data-summary>
            {#if line.action === "drop"}<s>{summary}</s>{:else}{summary}{/if}
          </span>
          <code class="sha">{line.shortId}</code>
        </button>
      </div>
      {#if line.action === "reword"}
        <label class="field">
          <span class="caption">New message</span>
          <textarea
            rows="3"
            aria-label="New message"
            value={line.newMessage}
            oninput={(event) => onchange(setNewMessage(plan, line.id, event.currentTarget.value))}
          ></textarea>
        </label>
      {/if}
      {#if combined !== undefined}
        <label class="field">
          <span class="caption">Combined message</span>
          <textarea
            rows="4"
            aria-label="Combined message"
            value={combinedMessage(plan, combined)}
            oninput={(event) => onchange(setCombined(plan, combined, event.currentTarget.value))}
          ></textarea>
        </label>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .todo {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Couleur de l'action : sélecteur (texte et contour) et barre ; pick garde `ink` et n'a pas de barre. */
  [data-action="pick"] {
    --action-color: var(--ink);
  }

  [data-action="reword"] {
    --action-color: var(--link);
  }

  [data-action="squash"],
  [data-action="fixup"] {
    --action-color: var(--rebase-squash);
  }

  [data-action="drop"] {
    --action-color: var(--danger);
  }

  .row {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 4px 8px;
    border-left: 3px solid var(--lane-1);
    border-radius: 7px;
    background: var(--surface-raised);
  }

  /* Barre d'action de 3 px, contre la bande de lane (la bordure) et sans décaler le contenu. */
  .row:not([data-action="pick"])::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 3px;
    background: var(--action-color);
  }

  .row[data-action="fixup"]::before {
    background: color-mix(in srgb, var(--rebase-squash) 50%, transparent);
  }

  .row[data-indented] {
    margin-left: 28px;
  }

  .row.selected {
    background: var(--selection);
    outline: 1px solid var(--border-strong);
  }

  .row.dragging {
    opacity: 0.5;
  }

  /* La capture de la souris donne le curseur de la liste à tout le geste. */
  .todo.grabbing {
    cursor: grabbing;
  }

  /*
   * Trait d'insertion, au milieu des 4 px entre deux lignes, ou contre le bord de la zone visible quand cette place en
   * sort ; il part du bord de la liste, même sur une ligne indentée.
   */
  .row[data-insert]::after {
    content: "";
    position: absolute;
    right: 0;
    left: -3px;
    height: var(--line-height);
    background: var(--focus);
    transform: translateY(var(--line-shift));
  }

  .row[data-insert="before"]::after {
    top: var(--line-offset);
  }

  .row[data-insert="after"]::after {
    bottom: var(--line-offset);
  }

  .row[data-indented][data-insert]::after {
    left: -31px;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .moves {
    display: inline-flex;
    gap: 2px;
  }

  .move {
    display: inline-flex;
    align-items: center;
    padding: 2px 4px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
  }

  .move:disabled {
    color: var(--muted);
    cursor: default;
  }

  .action {
    width: 88px;
    padding: 2px 6px;
    border: 1px solid var(--action-color);
    border-radius: 7px;
    background: var(--surface);
    color: var(--action-color);
    font: inherit;
    font-size: 12px;
  }

  .pick {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 2px 4px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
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

  .summary {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .sha {
    flex: none;
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-left: 104px;
  }

  .caption {
    color: var(--muted);
    font-size: 12px;
  }

  textarea {
    padding: 6px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    resize: vertical;
  }

  .move:focus-visible,
  .action:focus-visible,
  .pick:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
