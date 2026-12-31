<script lang="ts">
  import { untrack } from "svelte";
  import type {
    Column,
    CommitView,
    EdgeView,
    RefView,
    SizedColumn,
    WorktreeView,
  } from "../bindings";
  import type { InlineInput } from "../branchInput";
  import {
    DEFAULT_COLUMN_WIDTHS,
    FALLBACK_TITLE_WIDTHS,
    clampColumnWidth,
    fitWidths,
    maxColumnWidth,
    type ColumnWidths,
  } from "../columnWidths";
  import {
    LANE_WIDTH,
    MIN_GRAPH_WIDTH,
    MIN_MESSAGE_WIDTH,
    clampGraphWidth,
    defaultGraphWidth,
    lanesWidth,
    maxGraphWidth,
  } from "../graphWidth";
  import { laneBranch } from "../laneBranch";
  import { isMenuKey, menuEventAt } from "../menuKey";
  import { accessibleName, labelsByCommit, type RefLabelData } from "../refLabels";
  import { formatAbsolute, formatRelativeShort } from "../relativeTime";
  import { wipCounters, type WipCounts } from "../wipCounts";
  import CommitNode from "./CommitNode.svelte";
  import FileStatusIcon from "./FileStatusIcon.svelte";
  import RefLabel from "./RefLabel.svelte";
  import { withEmoji } from "../gitmoji";

  let {
    commits,
    refs,
    selected,
    hiddenColumns,
    openId = 0,
    savedWidth = null,
    settled = true,
    onselect,
    onhidecolumns,
    onwidth,
    columnWidths = {},
    oncolumnwidth,
    onrefclick,
    onrefdblclick,
    onrefcontextmenu,
    worktrees = [],
    onworktreeopen,
    onworktreecontextmenu,
    oncommitcontextmenu,
    inline = null,
    wip = null,
    wipSelected = false,
    onselectwip,
    ondeselect,
    faults = {},
    highlighted = new Set<string>(),
    matchesOnly = false,
    reveal = null,
  }: {
    /** Résultats de la recherche (`SearchBox`) : identifiants des commits surlignés. */
    highlighted?: ReadonlySet<string>;
    /** « Show matches only » : seules les lignes des commits surlignés restent affichées (les lanes restent celles de tout l'historique). */
    matchesOnly?: boolean;
    /** Une nouvelle valeur fait défiler le graphe jusqu'à la ligne de ce commit (résultat de recherche choisi). */
    /** Ligne à montrer : `id` d'un commit, ou `null` pour la ligne WIP. */
    reveal?: { id: string | null } | null;
    /** Clic droit (ou touche menu, Maj+F10 sur le résumé) sur une ligne de commit : l'identifiant du commit. */
    oncommitcontextmenu?: (id: string, event: MouseEvent) => void;
    /** Saisie en ligne d'un nom, à la place des étiquettes de la ligne de ce commit. */
    inline?: ({ commit: string } & InlineInput) | null;
    /** Commits à pousser fautifs (J-13) : identifiant du commit → champ en cause, calculé côté Rust. */
    faults?: Record<string, "author" | "committer">;
    /** Ligne WIP en tête du graphe : fichiers modifiés comptés par statut, `null` tant que l'état n'est pas lu. */
    wip?: { counts: WipCounts | null } | null;
    /** La ligne WIP est la sélection (et non un commit). */
    wipSelected?: boolean;
    onselectwip?: () => void;
    /** Clic simple isolé sur la ligne sélectionnée (commit ou WIP) : la sélection est retirée. */
    ondeselect?: () => void;
    /** Double-clic sur une étiquette de ref (celle de la colonne ou une flottante) : le nom de la ref. */
    /** Clic sur une étiquette de ref : sélection de la branche qui reçoit. */
    onrefclick?: (name: string) => void;
    onrefdblclick?: (name: string) => void;
    /** Clic droit sur une étiquette de ref : le nom de la ref. */
    onrefcontextmenu?: (name: string, event: MouseEvent) => void;
    /** Worktrees du dépôt : ceux en HEAD détachée ont une étiquette, ceux qui occupent une branche y mettent un arbre. */
    worktrees?: WorktreeView[];
    /** Double-clic (ou Entrée) sur l'étiquette d'un worktree détaché : son chemin. */
    onworktreeopen?: (path: string) => void;
    /** Clic droit, touche menu ou Maj+F10 sur l'étiquette d'un worktree détaché : son chemin. */
    onworktreecontextmenu?: (path: string, event: MouseEvent) => void;
    commits: CommitView[];
    /** Refs du dépôt : chacune s'affiche sur la ligne du commit qu'elle désigne. */
    refs: RefView[];
    /** Identifiant du commit sélectionné, ou `null`. */
    selected: string | null;
    hiddenColumns: Column[];
    /** Change à chaque ouverture d'un dépôt : la largeur par défaut est alors recalculée, pas avant. */
    openId?: number;
    /** Largeur du graphe réglée pour ce dépôt (pixels), ou `null` : défaut calculé. */
    savedWidth?: number | null;
    /** Faux tant que la disposition de la zone peut encore changer à l'ouverture (panneau de droite) : le défaut n'est pas figé avant. */
    settled?: boolean;
    onselect: (id: string) => void;
    onhidecolumns: (columns: Column[]) => void;
    /** Fin d'un glisser ou geste clavier sur le séparateur : la largeur réglée, ou `null` (retour au défaut). */
    onwidth?: (width: number | null) => void;
    /** Largeurs réglées (globales) des colonnes refs, auteur, date et SHA ; une colonne absente est à son défaut. */
    columnWidths?: ColumnWidths;
    /** Fin d'un glisser, d'un geste clavier ou d'un double-clic sur le bord d'un en-tête : toutes les largeurs réglées. */
    oncolumnwidth?: (widths: ColumnWidths) => void;
  } = $props();

  /** Hauteur d'une ligne ; la bande teintée en fait 30. */
  const ROW = 34;
  const LANE = LANE_WIDTH;
  const OVERSCAN = 8;
  /** Hauteur supposée tant que la zone n'est pas mesurée. */
  const FALLBACK_HEIGHT = 600;
  /** Hauteur de l'en-tête collant tant qu'il n'est pas mesuré. */
  const HEAD = 26;
  /** Entrées du menu qui prennent le focus (« Commit message » est cochée et désactivée). */
  const ENABLED_ITEMS = '[role=menuitemcheckbox]:not([aria-disabled="true"])';
  const COLUMNS: { id: Column; label: string }[] = [
    { id: "author", label: "Author" },
    { id: "date", label: "Date" },
    { id: "sha", label: "SHA" },
  ];
  /** Marge à gauche du titre d'une colonne, comprise dans son minimum. */
  const TITLE_PADDING = 10;
  /** Pas d'un geste clavier sur le bord d'un en-tête. */
  const COLUMN_STEP = 10;
  const TITLES: Record<SizedColumn, string> = {
    refs: "Branch / Tag",
    author: "Author",
    date: "Date",
    sha: "SHA",
  };

  let scrollTop = $state(0);
  let viewport = $state(0);
  let hovered: string | null = $state(null);
  /** Commit dont le bouton `.summary` a le focus clavier : sa date absolue s'affiche comme au survol. */
  let focusedDate: string | null = $state(null);
  /** Ligne de commit survolée : sa colonne des refs rappelle la branche de sa lane si elle n'a pas d'étiquette. */
  let hoveredRow: string | null = $state(null);
  /** Nom d'auteur survolé ou focalisé (infobulle avec l'adresse), par commit. */
  let hoveredAuthor: string | null = $state(null);
  let focusedAuthor: string | null = $state(null);
  let hoveredNode: string | null = $state(null);
  let focusedNode: string | null = $state(null);
  const nodeTipOpen = (id: string) => hoveredNode === id || focusedNode === id;
  /** Cellule des étiquettes survolée ou focalisée, par commit : ses étiquettes flottent entières. */
  let hoveredRefs: string | null = $state(null);
  let focusedRefs: string | null = $state(null);
  const floatingId = $derived(hoveredRefs ?? focusedRefs);
  let menu: { x: number; y: number } | null = $state(null);
  let menuElement: HTMLElement | undefined = $state();
  let rowsElement: HTMLElement | undefined = $state();
  let headElement: HTMLElement | undefined = $state();
  /** Largeur de la liste, sans sa barre de défilement (absente sous jsdom : `0`, aucune borne). */
  let rowsWidth = $state(0);

  // Hauteur et largeur visibles de la liste (absentes sous jsdom : `FALLBACK_HEIGHT`, largeur non mesurée).
  $effect(() => {
    const element = rowsElement;
    if (!element) return;
    viewport = element.clientHeight;
    rowsWidth = element.clientWidth;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      viewport = element.clientHeight;
      rowsWidth = element.clientWidth;
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  /** Fait défiler la liste jusqu'à la ligne du commit `id`, si elle n'est pas déjà entièrement visible. */
  function scrollToCommit(id: string) {
    const index = rows.findIndex((c) => c.id === id);
    const element = rowsElement;
    if (index < 0 || !element) return;
    // Position dans le contenu : l'en-tête collant, puis la ligne WIP (dans le flux), puis la liste virtualisée.
    const head = headElement?.offsetHeight || HEAD;
    const top = head + (wip ? ROW : 0) + index * ROW;
    const height = element.clientHeight || FALLBACK_HEIGHT;
    // L'en-tête collant recouvre le haut de la zone visible.
    if (top < element.scrollTop + head || top + ROW > element.scrollTop + height)
      element.scrollTop = Math.max(0, top - Math.floor(height / 2));
  }

  /** La ligne WIP est en tête du contenu : la montrer revient à remonter la liste. */
  function scrollToWip() {
    if (rowsElement) rowsElement.scrollTop = 0;
  }

  // La saisie en ligne s'ouvre sur une ligne que la liste virtualisée peut ne pas montrer : on la fait défiler en vue.
  $effect(() => {
    const id = inline?.commit;
    if (id === undefined) return;
    untrack(() => scrollToCommit(id));
  });

  // « Show matches only » change les lignes affichées : le commit sélectionné reste en vue.
  $effect(() => {
    void matchesOnly;
    untrack(() => {
      if (selected !== null) scrollToCommit(selected);
    });
  });

  // Un résultat de recherche choisi défile de même ; l'objet change à chaque choix, même sur le même commit.
  $effect(() => {
    const target = reveal;
    if (target === null) return;
    untrack(() => (target.id === null ? scrollToWip() : scrollToCommit(target.id)));
  });

  /** Clic droit sur une ligne de commit (hors étiquette de ref, qui a son propre menu). */
  function oncommitmenu(id: string, event: MouseEvent) {
    if (
      !oncommitcontextmenu ||
      (event.target as Element).closest("[data-ref], [data-inline-input]")
    )
      return;
    event.preventDefault();
    oncommitcontextmenu(id, event);
  }

  const x = (lane: number) => 16 + lane * LANE;
  /**
   * Le nœud WIP se tient sur la lane du commit que HEAD désigne (lane 0 sans commit). La mise en page
   * (crate `git`) réserve cette lane tant que la ligne WIP existe : aucun décalage à l'affichage.
   */
  const headCommit = $derived.by(() => {
    const target =
      refs.find((r) => r.kind === "branch" && r.current)?.target ??
      worktrees.find((w) => w.current)?.head;
    return commits.find((c) => c.id === target);
  });

  /**
   * Branche à rappeler sur une ligne sans étiquette, survolée ou focalisée : calculée à la demande pour cette
   * seule ligne (jamais pour toutes les lignes affichées), sur tout l'historique et non sur les seules lignes filtrées.
   */
  function recallFor(id: string, labelCount: number): RefLabelData | null {
    if (labelCount > 0 || inline?.commit === id) return null;
    if (hoveredRow !== id && focusedDate !== id) return null;
    return laneBranch(
      commits,
      commits.findIndex((c) => c.id === id),
      labelMap,
    );
  }
  const shown = (column: Column) => !hiddenColumns.includes(column);

  /** Zone du graphe : la liste des commits, sans `BranchSidebar` ni panneau de droite (absente sous jsdom : `0`). */
  let zoneElement: HTMLElement | undefined = $state();
  let zone = $state(0);
  $effect(() => {
    const element = zoneElement;
    if (!element) return;
    zone = element.clientWidth;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => (zone = element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  });

  /** Largeur de toutes les lanes de la mise en page reçue (avec la lane que la ligne WIP pousse, le cas échéant). */
  const lanes = $derived(lanesWidth(commits));
  /**
   * Défaut figé : calculé à l'ouverture d'un dépôt (dès que la zone est mesurée), pas à chaque fetch ;
   * les lanes ajoutées ensuite au-delà de la largeur sont coupées, signalées par le fondu.
   */
  let frozen: number | null = $state(null);
  let lastOpen: unknown = undefined;
  $effect.pre(() => {
    const open = openId;
    const measured = zone;
    const ready = settled;
    untrack(() => {
      if (open !== lastOpen) frozen = null;
      lastOpen = open;
      if (frozen === null && ready && measured > 0) frozen = defaultGraphWidth(lanes, measured);
    });
  });
  /** Repart de la préférence du dépôt, puis suit les gestes (le parent la mémorise aussi). */
  let adjusted: number | null = $derived(savedWidth);
  /** Glisser en cours : la largeur suit le pointeur, rien n'est écrit avant la fin. */
  let drag: { startX: number; startWidth: number; width: number } | null = $state(null);

  function currentWidth(): number {
    if (drag) return drag.width;
    if (adjusted !== null) return Math.max(MIN_GRAPH_WIDTH, adjusted);
    return frozen ?? defaultGraphWidth(lanes, zone);
  }
  /** Colonnes dont on règle la largeur et qui sont affichées : les refs, puis auteur, date et SHA visibles. */
  const sizedIds = $derived<SizedColumn[]>([
    "refs",
    ...COLUMNS.filter((c) => shown(c.id)).map((c) => c.id),
  ]);
  /** Largeur du titre entier de chaque en-tête, mesurée sur l'en-tête rendu (vide sous jsdom : repli). */
  let titleWidths: ColumnWidths = $state({});
  const minOf = (id: SizedColumn) => titleWidths[id] ?? FALLBACK_TITLE_WIDTHS[id];

  function measureTitles() {
    const head = headElement;
    if (!head) return;
    const next: ColumnWidths = {};
    for (const title of head.querySelectorAll<HTMLElement>("[data-title]")) {
      const width = Math.ceil(title.getBoundingClientRect().width);
      if (width > 0) next[title.dataset.title as SizedColumn] = width + TITLE_PADDING;
    }
    if (JSON.stringify(next) !== JSON.stringify(untrack(() => titleWidths))) titleWidths = next;
  }
  $effect(() => {
    void sizedIds.join();
    measureTitles();
    // La police de l'en-tête peut arriver après le premier rendu.
    void document.fonts?.ready.then(measureTitles);
  });

  /**
   * Le message garde 200 px : le graphe ne dépasse pas ce que la liste laisse une fois les autres colonnes
   * à leur minimum (au moins `MIN_GRAPH_WIDTH`).
   */
  const graphCap = $derived(
    maxGraphWidth(
      rowsWidth,
      sizedIds.reduce((total, id) => total + minOf(id), 0),
    ),
  );
  const graphWidth = $derived.by(() =>
    Math.round(Math.max(MIN_GRAPH_WIDTH, Math.min(currentWidth(), graphCap))),
  );
  /** Des lanes dépassent la largeur : le fondu au bord les signale. */
  const cut = $derived(lanes > graphWidth);

  /** Largeurs réglées, ou celles du parent (les gestes les mettent à jour sans attendre). */
  let adjustedWidths: ColumnWidths = $derived(columnWidths);
  /**
   * Largeurs affichées des colonnes visibles : les largeurs réglées, rétrécies ensemble (aucune sous son titre)
   * quand le message n'aurait plus 200 px. Les largeurs réglées ne changent pas.
   */
  const fitted = $derived.by(() => {
    const room =
      rowsWidth > 0 ? rowsWidth - graphWidth - MIN_MESSAGE_WIDTH : Number.POSITIVE_INFINITY;
    const fit = fitWidths(
      sizedIds.map((id) => adjustedWidths[id] ?? DEFAULT_COLUMN_WIDTHS[id]),
      sizedIds.map(minOf),
      room,
    );
    return Object.fromEntries(sizedIds.map((id, i) => [id, fit[i]])) as Record<SizedColumn, number>;
  });
  /** Glisser en cours sur le bord d'un en-tête : la largeur suit le pointeur, rien n'est écrit avant la fin. */
  let columnDrag: {
    id: SizedColumn;
    startX: number;
    startWidth: number;
    width: number;
    max: number;
  } | null = $state(null);
  const widthOf = $derived.by<Record<SizedColumn, number>>(() =>
    columnDrag ? { ...fitted, [columnDrag.id]: columnDrag.width } : fitted,
  );
  /** Plus grande largeur de la colonne : le message garde 200 px, le graphe et les autres colonnes leur largeur. */
  function maxOf(id: SizedColumn): number {
    const others = sizedIds.reduce((total, other) => total + (other === id ? 0 : fitted[other]), 0);
    return Math.max(minOf(id), maxColumnWidth(rowsWidth, graphWidth, others));
  }

  function startColumnDrag(event: PointerEvent, id: SizedColumn) {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    columnDrag = {
      id,
      startX: event.clientX,
      startWidth: fitted[id],
      width: fitted[id],
      max: maxOf(id),
    };
  }

  function moveColumnDrag(event: PointerEvent) {
    if (!columnDrag) return;
    const { id, startX, startWidth, max } = columnDrag;
    columnDrag.width = clampColumnWidth(startWidth + event.clientX - startX, minOf(id), max);
  }

  function endColumnDrag() {
    if (!columnDrag) return;
    const { id, width, startWidth } = columnDrag;
    columnDrag = null;
    if (width === startWidth) return;
    setColumnWidth(id, width);
  }

  function setColumnWidth(id: SizedColumn, width: number | null) {
    const next = { ...adjustedWidths };
    if (width === null) delete next[id];
    else next[id] = width;
    adjustedWidths = next;
    oncolumnwidth?.({ ...next });
  }

  function keyColumn(event: KeyboardEvent, id: SizedColumn) {
    const step =
      event.key === "ArrowRight" ? COLUMN_STEP : event.key === "ArrowLeft" ? -COLUMN_STEP : 0;
    if (step === 0) return;
    event.preventDefault();
    setColumnWidth(id, clampColumnWidth(widthOf[id] + step, minOf(id), maxOf(id)));
  }

  function startDrag(event: PointerEvent) {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { startX: event.clientX, startWidth: graphWidth, width: graphWidth };
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) return;
    drag.width = clampGraphWidth(drag.startWidth + event.clientX - drag.startX, lanes, graphCap);
  }

  function endDrag() {
    if (!drag) return;
    const { width, startWidth } = drag;
    drag = null;
    if (width === startWidth) return;
    adjusted = width;
    onwidth?.(width);
  }

  /** Double-clic : retour au défaut, recalculé sur les lanes présentes. */
  function resetWidth() {
    adjusted = null;
    frozen = defaultGraphWidth(lanes, zone);
    onwidth?.(null);
  }

  function keyResize(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" ? LANE : event.key === "ArrowLeft" ? -LANE : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = clampGraphWidth(graphWidth + step, lanes, graphCap);
    adjusted = next;
    onwidth?.(next);
  }
  /** Étiquettes par commit, la prioritaire d'abord (voir `refLabels.ts`). */
  const labelMap = $derived(labelsByCommit(refs, worktrees));
  /** Commits que désigne une ref de type stash : leur nœud est un carré à icône d'archive. */
  const stashTargets = $derived(
    new Set(refs.filter((r) => r.kind === "stash").map((r) => r.target)),
  );

  /**
   * Les étiquettes flottent si la ligne en porte plusieurs (« +n ») ou si le nom de l'unique
   * étiquette est coupé ; sinon elles s'afficheraient en double, au même endroit.
   */
  function needsFloating(cell: HTMLElement, count: number): boolean {
    const name = cell.querySelector<HTMLElement>(".name");
    return count > 1 || (name !== null && name.scrollWidth > name.clientWidth);
  }
  function enterRefs(event: Event, id: string, count: number) {
    if (needsFloating(event.currentTarget as HTMLElement, count)) hoveredRefs = id;
  }
  function focusRefs(event: Event, id: string, count: number) {
    if (needsFloating(event.currentTarget as HTMLElement, count)) focusedRefs = id;
  }
  /** Le focus passe du groupe à une étiquette flottante de worktree, ou en revient : elles restent ouvertes. */
  function blurRefs(event: FocusEvent) {
    const next = event.relatedTarget;
    if (!(next instanceof Node && (event.currentTarget as HTMLElement).contains(next)))
      focusedRefs = null;
  }
  /** Menu de l'étiquette : celui de sa ref, ou celui du worktree détaché, qui n'en est pas une. */
  function openLabelMenu(label: RefLabelData, event: MouseEvent) {
    if (label.variant === "worktree" && label.worktree) {
      event.preventDefault();
      onworktreecontextmenu?.(label.worktree.path, event);
    } else onrefcontextmenu?.(label.name, event);
  }
  /** Double-clic sur l'étiquette : checkout de sa ref, ou ouverture du worktree détaché. */
  function activateLabel(label: RefLabelData) {
    if (label.variant === "worktree" && label.worktree) onworktreeopen?.(label.worktree.path);
    else onrefdblclick?.(label.name);
  }
  /** Touches d'une étiquette au clavier : menu, et Entrée pour un worktree (Checkout d'une branche : par son menu). */
  function onlabelkeydown(event: KeyboardEvent, label: RefLabelData) {
    if (event.target !== event.currentTarget) return;
    if (isMenuKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      openLabelMenu(label, menuEventAt(event.currentTarget as Element));
    } else if (event.key === "Enter" && label.variant === "worktree") {
      event.preventDefault();
      event.stopPropagation();
      activateLabel(label);
    }
  }
  const template = $derived(
    [
      `${widthOf.refs}px`,
      `${graphWidth}px`,
      "minmax(0, 1fr)",
      ...COLUMNS.filter((c) => shown(c.id)).map((c) => `${widthOf[c.id]}px`),
    ].join(" "),
  );
  /** Lignes affichées : tout l'historique, ou les seuls résultats de la recherche. */
  const rows = $derived(matchesOnly ? commits.filter((c) => highlighted.has(c.id)) : commits);
  const first = $derived(Math.max(0, Math.floor(scrollTop / ROW) - OVERSCAN));
  const last = $derived(
    Math.min(rows.length, Math.ceil((scrollTop + (viewport || FALLBACK_HEIGHT)) / ROW) + OVERSCAN),
  );
  const visible = $derived(rows.slice(first, last));

  /**
   * Hauteur du trait WIP dans la liste : de son haut jusqu'au centre du nœud du dernier commit de la courante.
   * `null` sans commit désigné par HEAD, ou s'il n'est pas dans les lignes.
   */
  const wipLinkHeight = $derived.by(() => {
    if (!headCommit) return null;
    const index = rows.findIndex((c) => c.id === headCommit.id);
    return index < 0 ? null : index * ROW + ROW / 2;
  });
  /** Lane du WIP : celle de la courante. */
  const wipLane = $derived(headCommit?.lane ?? 0);
  /** Trait pointillé droit et vertical dans la lane de la courante, sans coude. */
  const wipLinkPath = $derived(wipLinkHeight === null ? "" : `M${x(wipLane)} 0V${wipLinkHeight}`);
  const wipColor = $derived(headCommit?.color ?? 0);
  const counters = $derived(wip?.counts ? wipCounters(wip.counts) : []);
  /** Nom accessible de la ligne WIP : « WIP » puis les compteurs affichés, en toutes lettres. */
  const wipName = $derived(["WIP", ...counters.map((c) => c.label)].join(", "));

  /** Tronçon à angles droits et coude arrondi ; la ligne fait `ROW` de haut, le nœud est à mi-hauteur. */
  function path(edge: EdgeView): string {
    const mid = ROW / 2;
    const [a, b] = [x(edge.from), x(edge.to)];
    if (edge.kind === "through") return `M${a} 0V${ROW}`;
    const radius = Math.min(8, Math.abs(b - a), mid);
    const sign = b > a ? 1 : -1;
    if (edge.kind === "in") {
      if (a === b) return `M${a} 0V${mid}`;
      return `M${a} 0V${mid - radius}Q${a} ${mid} ${a + sign * radius} ${mid}H${b}`;
    }
    if (a === b) return `M${a} ${mid}V${ROW}`;
    return `M${a} ${mid}H${b - sign * radius}Q${b} ${mid} ${b} ${mid + radius}V${ROW}`;
  }

  function toggle(column: Column) {
    onhidecolumns(
      hiddenColumns.includes(column)
        ? hiddenColumns.filter((c) => c !== column)
        : [...hiddenColumns, column],
    );
  }

  function openMenu(event: MouseEvent) {
    event.preventDefault();
    menu = { x: Math.min(event.clientX, window.innerWidth - 180), y: event.clientY };
    queueMicrotask(() => menuElement?.querySelector<HTMLElement>(ENABLED_ITEMS)?.focus());
  }

  function closeMenu(refocus: boolean) {
    menu = null;
    if (refocus) headElement?.focus();
  }

  /** Touche menu ou Maj+F10 : ouvre le menu des colonnes comme un clic droit sur l'en-tête. */
  function onheadkeydown(event: KeyboardEvent) {
    if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
    event.preventDefault();
    const box =
      event.currentTarget instanceof HTMLElement
        ? event.currentTarget.getBoundingClientRect()
        : { left: 0, bottom: 0 };
    openMenu(new MouseEvent("contextmenu", { clientX: box.left + 16, clientY: box.bottom }));
  }

  /** Fenêtre d'un double-clic : un clic simple isolé n'est reconnu qu'une fois elle écoulée. */
  const DOUBLE_CLICK = 500;
  let deselectTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelDeselect() {
    clearTimeout(deselectTimer);
    deselectTimer = undefined;
  }
  $effect(() => cancelDeselect);

  /**
   * Clic sur le résumé d'une ligne : une ligne non sélectionnée l'est tout de suite ; un clic simple
   * (`detail` 1) sur la ligne sélectionnée la désélectionne après la fenêtre de double-clic, sauf si
   * un autre clic ou un `dblclick` arrive entre-temps. Le clavier (`detail` 0) ne désélectionne pas. La suite d'un
   * double-clic ne fait rien : elle a pu commencer sur `DiffView`, dont le graphe vient de reprendre la place.
   */
  function clickRow(event: MouseEvent, still: () => boolean, select: () => void) {
    if (event.detail > 1) return;
    if (!still()) {
      select();
      return;
    }
    if (!ondeselect) {
      select();
      return;
    }
    if (event.detail !== 1) return;
    cancelDeselect();
    deselectTimer = setTimeout(() => {
      deselectTimer = undefined;
      if (still()) ondeselect?.();
    }, DOUBLE_CLICK);
  }

  function onmenukeydown(event: KeyboardEvent) {
    const items = [...(menuElement?.querySelectorAll<HTMLElement>(ENABLED_ITEMS) ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    }
  }
</script>

<svelte:window
  onclickcapture={cancelDeselect}
  ondblclickcapture={cancelDeselect}
  onpointerdown={(e) => menu && !menuElement?.contains(e.target as Node) && closeMenu(false)}
/>

<!-- Bord droit d'un en-tête : « window splitter » d'ARIA 1.2 (valeurs, flèches), comme le séparateur du graphe. -->
{#snippet resizer(id: SizedColumn)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="resizer"
    class:dragging={columnDrag?.id === id}
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize {TITLES[id]} column"
    data-column={id}
    aria-valuemin={minOf(id)}
    aria-valuemax={rowsWidth > 0 ? maxOf(id) : undefined}
    aria-valuenow={widthOf[id]}
    tabindex="0"
    onpointerdown={(e) => startColumnDrag(e, id)}
    onpointermove={moveColumnDrag}
    onpointerup={endColumnDrag}
    onpointercancel={endColumnDrag}
    ondblclick={() => setColumnWidth(id, null)}
    onkeydown={(e) => keyColumn(e, id)}
  ></div>
{/snippet}

<section
  class="graph"
  style="--columns: {template}; --refs-width: {widthOf.refs}px"
  bind:this={zoneElement}
>
  <div class="main">
    <div
      class="rows"
      bind:this={rowsElement}
      onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
    >
      <div
        class="head"
        role="group"
        tabindex="0"
        aria-label="Column headers"
        bind:this={headElement}
        oncontextmenu={openMenu}
        onkeydown={onheadkeydown}
      >
        <span><span data-title="refs">{TITLES.refs}</span>{@render resizer("refs")}</span>
        <span>Graph</span>
        <span>Commit message</span>
        {#each COLUMNS.filter((c) => shown(c.id)) as column (column.id)}
          <span>
            <span data-title={column.id}>{column.label}</span>{@render resizer(column.id)}
          </span>
        {/each}
      </div>
      {#if wip}
        <div class="row wip" style="--lane: var(--lane-{wipColor + 1})">
          {#if wipSelected}<span class="frame" data-frame aria-hidden="true"></span>{/if}
          <div class="refs"></div>
          <div class="lanes" data-lanes>
            {#if x(wipLane) < graphWidth}
              <span
                class="band-graph"
                data-band-graph
                style="left: {x(wipLane)}px"
                aria-hidden="true"
              ></span>
            {/if}
            <svg width={graphWidth} height={ROW} aria-hidden="true">
              {#if commits.length > 0 && x(wipLane) < graphWidth}
                <path class="link" d="M{x(wipLane)} {ROW / 2}V{ROW}" />
              {/if}
            </svg>
            {#if x(wipLane) - 12 < graphWidth}
              <span class="node-slot" style="left: {x(wipLane) - 12}px">
                <CommitNode author="" color={wipColor} wip />
              </span>
            {/if}
          </div>
          <div class="band" data-band>
            <button
              type="button"
              class="summary"
              data-wip
              aria-label={wipName}
              aria-current={wipSelected ? "true" : undefined}
              onclick={(e) =>
                clickRow(
                  e,
                  () => wipSelected,
                  () => onselectwip?.(),
                )}
            >
              <span class="wip-name">WIP</span>
              {#each counters as counter (counter.status)}
                <span class="wip-count" data-wip-count title={counter.label}>
                  <FileStatusIcon status={counter.status} decorative />{counter.count}
                </span>
              {/each}
            </button>
          </div>
        </div>
      {/if}
      <div class="spacer" role="list" style="height: {rows.length * ROW}px">
        {#each visible as commit, i (commit.id)}
          {@const labels = labelMap[commit.id] ?? []}
          {@const recall = recallFor(commit.id, labels.length)}
          <!-- Le clic droit d'une ligne de commit ouvre son menu ; le clavier passe par le résumé (Maj+F10). -->
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <div
            class="row"
            class:match={highlighted.has(commit.id)}
            data-match={highlighted.has(commit.id) ? "" : undefined}
            role="listitem"
            style="--lane: var(--lane-{commit.color + 1}); top: {(first + i) * ROW}px"
            oncontextmenu={(event) => oncommitmenu(commit.id, event)}
            onmouseenter={() => (hoveredRow = commit.id)}
            onmouseleave={() => {
              if (hoveredRow === commit.id) hoveredRow = null;
            }}
          >
            {#if selected === commit.id}<span class="frame" data-frame aria-hidden="true"
              ></span>{/if}
            <div class="refs" data-refs>
              {#if inline && inline.commit === commit.id}
                <RefLabel name="" variant="synced" input={inline} />
              {:else if labels.length > 0}
                <!-- Un groupe focusable (nom des refs en étiquette accessible) : au survol ou au focus, ses étiquettes flottent entières. -->
                <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
                <div
                  class="labels"
                  data-labels
                  role="group"
                  tabindex="0"
                  aria-label="Refs: {labels.map(accessibleName).join(', ')}"
                  onmouseenter={(e) => enterRefs(e, commit.id, labels.length)}
                  onmouseleave={() => (hoveredRefs = null)}
                  onfocusin={(e) => focusRefs(e, commit.id, labels.length)}
                  onfocusout={blurRefs}
                  onkeydown={(e) => {
                    // Touche menu ou Maj+F10 sur le groupe : le menu de l'étiquette prioritaire, comme son clic droit.
                    if (e.key === "Escape") {
                      // Une étiquette flottante de worktree disparaît avec les autres : le focus revient au groupe.
                      e.currentTarget.focus();
                      focusedRefs = null;
                    } else onlabelkeydown(e, labels[0]);
                  }}
                >
                  <RefLabel
                    name={labels[0].name}
                    variant={labels[0].variant}
                    published={labels[0].published}
                    current={labels[0].current}
                    worktree={labels[0].worktree}
                    color={commit.color}
                    onclick={labels[0].variant === "worktree" ? undefined : onrefclick}
                    ondblclick={() => activateLabel(labels[0])}
                    oncontextmenu={(_, event) => openLabelMenu(labels[0], event)}
                  />
                  {#if labels.length > 1}<span class="more" data-more>
                      +{labels.length - 1}
                    </span>{/if}
                  {#if floatingId === commit.id}
                    <div class="floating" data-floating>
                      {#each labels as label (label.variant + (label.worktree?.path ?? "") + label.name)}
                        <RefLabel
                          name={label.name}
                          variant={label.variant}
                          published={label.published}
                          current={label.current}
                          worktree={label.worktree}
                          color={commit.color}
                          full
                          onclick={label.variant === "worktree" ? undefined : onrefclick}
                          ondblclick={() => activateLabel(label)}
                          oncontextmenu={(_, event) => openLabelMenu(label, event)}
                          onkeydown={label.variant === "worktree"
                            ? (event) => onlabelkeydown(event, label)
                            : undefined}
                        />
                      {/each}
                    </div>
                  {/if}
                </div>
                <span class="wire" data-wire aria-hidden="true"></span>
              {:else if recall !== null}
                <RefLabel
                  name={recall.name}
                  variant={recall.variant}
                  published={recall.published}
                  current={recall.current}
                  worktree={recall.worktree}
                  color={commit.color}
                  recall
                />
              {/if}
            </div>
            <div class="lanes" data-lanes>
              {#if x(commit.lane) < graphWidth}
                <span
                  class="band-graph"
                  data-band-graph
                  style="left: {x(commit.lane)}px"
                  aria-hidden="true"
                ></span>
              {/if}
              <svg width={graphWidth} height={ROW} aria-hidden="true">
                {#if labels.length > 0}
                  <line
                    class="wire-line"
                    x1="0"
                    x2={x(commit.lane) - 12}
                    y1={ROW / 2}
                    y2={ROW / 2}
                  />
                {/if}
                {#each commit.edges as edge, k (k)}
                  {#if x(Math.min(edge.from, edge.to)) < graphWidth}
                    <path d={path(edge)} style="--lane: var(--lane-{edge.color + 1})" />
                  {/if}
                {/each}
              </svg>
              {#if x(commit.lane) - 12 < graphWidth}
                {#if stashTargets.has(commit.id)}
                  <span class="node-slot" style="left: {x(commit.lane) - 12}px">
                    <CommitNode
                      author={commit.author}
                      color={commit.color}
                      stash
                      merge={commit.merge}
                      fault={faults[commit.id] ?? null}
                    />
                  </span>
                {:else}
                  <!-- Le nœud prend le focus clavier : son infobulle (hors de `.lanes`, qui rogne) donne l'adresse. -->
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                  <span
                    class="node-slot"
                    style="left: {x(commit.lane) - 12}px"
                    tabindex="0"
                    role="group"
                    aria-label={commit.author}
                    aria-describedby={nodeTipOpen(commit.id) ? `node-tip-${commit.id}` : undefined}
                    onmouseenter={() => (hoveredNode = commit.id)}
                    onmouseleave={() => (hoveredNode = null)}
                    onfocus={() => (focusedNode = commit.id)}
                    onblur={() => (focusedNode = null)}
                  >
                    <CommitNode
                      author={commit.author}
                      color={commit.color}
                      merge={commit.merge}
                      fault={faults[commit.id] ?? null}
                    />
                  </span>
                {/if}
              {/if}
              {#if cut}<span class="fade" data-fade aria-hidden="true"></span>{/if}
            </div>
            {#if nodeTipOpen(commit.id) && x(commit.lane) - 12 < graphWidth}
              <span
                role="tooltip"
                class="tooltip node-tip"
                id="node-tip-{commit.id}"
                style="left: {x(commit.lane) - 12}px"
              >
                {commit.author} &lt;{commit.authorEmail}&gt;
              </span>
            {/if}
            <div class="band" data-band>
              <button
                type="button"
                class="summary"
                data-commit={commit.id}
                data-matched={highlighted.has(commit.id) ? "" : undefined}
                aria-current={selected === commit.id ? "true" : undefined}
                aria-describedby={focusedDate === commit.id &&
                shown("date") &&
                commit.timestamp !== null
                  ? `date-tip-${commit.id}`
                  : undefined}
                onclick={(e) =>
                  clickRow(
                    e,
                    () => selected === commit.id,
                    () => onselect(commit.id),
                  )}
                onfocus={() => (focusedDate = commit.id)}
                onblur={() => {
                  if (focusedDate === commit.id) focusedDate = null;
                }}
                onkeydown={(e) => {
                  if (!isMenuKey(e) || !oncommitcontextmenu) return;
                  e.preventDefault();
                  oncommitcontextmenu(commit.id, menuEventAt(e.currentTarget));
                }}
              >
                {#if faults[commit.id]}<span class="fault-mark">
                    ✕ {faults[commit.id]}
                  </span>{/if}{withEmoji(commit.summary)}
              </button>
              {#if shown("author")}
                <span class="who">
                  <!-- Le nom d'auteur prend le focus clavier : son infobulle donne l'adresse. -->
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions -->
                  <span
                    class="author muted"
                    tabindex="0"
                    aria-describedby={hoveredAuthor === commit.id || focusedAuthor === commit.id
                      ? `author-tip-${commit.id}`
                      : undefined}
                    onmouseenter={() => (hoveredAuthor = commit.id)}
                    onmouseleave={() => (hoveredAuthor = null)}
                    onfocus={() => (focusedAuthor = commit.id)}
                    onblur={() => (focusedAuthor = null)}
                  >
                    {commit.author}
                  </span>
                  {#if hoveredAuthor === commit.id || focusedAuthor === commit.id}
                    <span role="tooltip" class="tooltip" id="author-tip-{commit.id}">
                      {commit.author} &lt;{commit.authorEmail}&gt;
                    </span>
                  {/if}
                </span>
              {/if}
              {#if shown("date") && commit.timestamp !== null}
                <span class="date muted">
                  <time
                    datetime={new Date(commit.timestamp * 1000).toISOString()}
                    onmouseenter={() => (hovered = commit.id)}
                    onmouseleave={() => (hovered = null)}
                  >
                    {formatRelativeShort(commit.timestamp)}
                  </time>
                  {#if hovered === commit.id || focusedDate === commit.id}
                    <span role="tooltip" class="tooltip" id="date-tip-{commit.id}">
                      {formatAbsolute(commit.timestamp)}
                    </span>
                  {/if}
                </span>
              {:else if shown("date")}
                <span></span>
              {/if}
              {#if shown("sha")}<span class="sha muted">{commit.id.slice(0, 7)}</span>{/if}
            </div>
          </div>
        {/each}
        {#if wip && wipLinkHeight !== null && x(wipLane) < graphWidth}
          <!-- Après les lignes ; le trait descend dans la lane réservée par la mise en page, droit jusqu'au nœud de la courante. -->
          <div
            class="wip-link-layer"
            style="grid-template-columns: {widthOf.refs}px {graphWidth}px"
          >
            <svg
              data-wip-link
              width={graphWidth}
              height={wipLinkHeight}
              aria-hidden="true"
              style="--lane: var(--lane-{wipColor + 1})"
            >
              <path class="wip-link-line" d={wipLinkPath} />
            </svg>
          </div>
        {/if}
      </div>
    </div>
    <!-- Un séparateur focusable (valeurs, flèches) est un « window splitter » d'ARIA 1.2 : un widget, que la règle de Svelte ne reconnaît pas. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="splitter"
      class:dragging={drag !== null}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize graph"
      aria-valuemin={MIN_GRAPH_WIDTH}
      aria-valuemax={Math.max(Math.min(lanes, graphCap), MIN_GRAPH_WIDTH, graphWidth)}
      aria-valuenow={graphWidth}
      tabindex="0"
      style="left: {widthOf.refs + graphWidth - 3}px"
      onpointerdown={startDrag}
      onpointermove={moveDrag}
      onpointerup={endDrag}
      onpointercancel={endDrag}
      ondblclick={resetWidth}
      onkeydown={keyResize}
    ></div>
  </div>

  {#if menu}
    <div
      class="menu"
      role="menu"
      tabindex="-1"
      aria-label="Columns"
      style="left: {menu.x}px; top: {menu.y}px"
      bind:this={menuElement}
      onkeydown={onmenukeydown}
    >
      <button type="button" role="menuitemcheckbox" aria-checked="true" aria-disabled="true">
        <span class="check" aria-hidden="true">✓</span>
        Commit message
      </button>
      {#each COLUMNS as column (column.id)}
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={shown(column.id)}
          onclick={() => toggle(column.id)}
        >
          <span class="check" aria-hidden="true">{shown(column.id) ? "✓" : ""}</span>
          {column.label}
        </button>
      {/each}
      <p class="note">Graph is always shown.</p>
    </div>
  {/if}

  <footer class="hint">
    Click the branch that receives, then right-click the source branch to merge or rebase.
  </footer>
</section>

<style>
  .graph {
    display: flex;
    flex: 1;
    flex-direction: column;
    /* La zone ne dépend pas de ses colonnes : sa largeur est celle qu'on mesure pour le défaut. */
    min-width: 0;
    min-height: 0;
  }

  .main {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .rows {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
  }

  /* Séparateur entre graphe et message : zone à saisir de 7 px, trait fin au milieu. */
  .splitter {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 3;
    width: 7px;
    cursor: col-resize;
    touch-action: none;
  }

  .splitter::after {
    content: "";
    position: absolute;
    inset: 0 3px;
    border-left: 1px solid var(--border);
  }

  .splitter:hover::after,
  .splitter.dragging::after {
    border-left-color: var(--focus);
  }

  .splitter:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .head,
  .row {
    display: grid;
    grid-template-columns: var(--columns);
    align-items: center;
  }

  .head {
    position: sticky;
    top: 0;
    z-index: 2;
    height: 26px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
    text-transform: uppercase;
  }

  .head > span {
    position: relative;
    padding-left: 10px;
  }

  /* Le titre ne se coupe jamais : sa largeur est le minimum de la colonne. */
  .head [data-title] {
    white-space: nowrap;
  }

  /* Repère de glisser sur le bord droit d'un en-tête réglable : zone à saisir de 7 px, trait fin au milieu. */
  .resizer {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 7px;
    cursor: col-resize;
    touch-action: none;
  }

  .resizer::after {
    content: "";
    position: absolute;
    inset: 4px 3px;
    border-left: 1px solid var(--border);
  }

  .resizer:hover::after,
  .resizer.dragging::after {
    border-left-color: var(--focus);
  }

  .resizer:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .head:focus-visible,
  .menu button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .spacer {
    position: relative;
    background: var(--surface);
  }

  .row {
    /* Part de la couleur de la lane dans la bande : à partir du message, puis dans la colonne du graphe. */
    --band-message: 14%;
    --band-graph: 7%;
    position: absolute;
    left: 0;
    right: 0;
    height: 34px;
  }

  /* La ligne WIP n'est pas virtualisée : elle ferme l'en-tête collant, dans le flux. */
  .row.wip {
    position: relative;
  }

  /* Résultat de recherche : fond teinté du focus et résumé en gras (jamais la couleur seule) ; la sélection l'emporte. */
  .row.match .band {
    background: color-mix(in srgb, var(--focus) 28%, var(--surface));
  }

  .summary[data-matched] {
    font-weight: 700;
  }

  /* Lien en pointillés du nœud WIP vers le commit que HEAD désigne. */
  .link {
    stroke-dasharray: 3 3;
  }

  /* Trait WIP dans la liste : une seule couche, hors de la virtualisation, qui ne reçoit aucun geste. */
  .wip-link-layer {
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    right: 0;
    display: grid;
    pointer-events: none;
  }

  .wip-link-layer svg {
    position: static;
    grid-column: 2;
  }

  path.wip-link-line {
    stroke-dasharray: 3 3;
  }

  .wip-name {
    margin-right: 8px;
    font-weight: 600;
  }

  /* Compteur par statut : icône de statut de fichier et nombre, sur une seule ligne. */
  .wip-count {
    display: inline-flex;
    gap: 3px;
    align-items: center;
    margin-right: 10px;
    color: var(--muted);
    font-size: 12px;
    white-space: nowrap;
    vertical-align: middle;
  }

  /* Survol : la bande se renforce, rien d'autre (ni cadre, ni lueur). La ligne sélectionnée a une bande transparente. */
  .row:hover {
    --band-message: 24%;
    --band-graph: 12%;
  }

  /* Clair : 10 % / 5 % au repos, 18 % / 9 % au survol ; suit le thème effectif posé sur la racine par `App`. */
  :global(:root[data-theme="light"]) .row {
    --band-message: 10%;
    --band-graph: 5%;
  }

  :global(:root[data-theme="light"]) .row:hover {
    --band-message: 18%;
    --band-graph: 9%;
  }

  .lanes {
    position: relative;
    height: 34px;
    /* Les lanes au-delà de la largeur sont coupées, mais pas les 8 px de lueur du Halo autour des nœuds. */
    overflow: clip;
    overflow-clip-margin: 8px;
  }

  /* Fondu au bord droit : les lanes au-delà de la largeur sont coupées ; un dégradé vers la surface, sans couleur propre. */
  .fade {
    position: absolute;
    inset: 0 0 0 auto;
    width: 24px;
    background: linear-gradient(to right, transparent, var(--surface));
    pointer-events: none;
  }

  svg {
    position: absolute;
    inset: 0;
    /* Le trait déborde de la boîte du SVG d'une demi-épaisseur : le cadre `.lanes` coupe à 8 px. */
    overflow: visible;
  }

  path {
    fill: none;
    stroke: var(--lane);
    stroke-width: 2;
    /* Aucune lueur Halo sur les traits : WebKit ignore `filter` sur un élément intérieur d'un SVG, Chromium le dessine
       et rend les lanes floues. Même rendu partout : aucun. */
  }

  .node-slot {
    position: absolute;
    top: 5px;
  }

  .band {
    display: grid;
    grid-column: 3 / -1;
    grid-template-columns: subgrid;
    align-items: center;
    position: relative;
    height: 30px;
    background: color-mix(in srgb, var(--lane) var(--band-message), var(--surface));
    font-size: 13px;
  }

  /* Bande dans la colonne du graphe : du centre du nœud au bord droit, sous les lanes et le nœud. */
  .band-graph {
    position: absolute;
    top: 2px;
    right: 0;
    height: 30px;
    background: color-mix(in srgb, var(--lane) var(--band-graph), var(--surface));
    pointer-events: none;
  }

  .band > span {
    padding-left: 10px;
  }

  .summary,
  .author,
  .sha {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .summary {
    padding: 0 0 0 13px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  /* Commit à pousser fautif : le champ en toutes lettres, avant le résumé pour que la troncature ne le coupe pas. */
  .fault-mark {
    margin-right: 8px;
    color: var(--danger);
    font-size: 12px;
    font-weight: 600;
  }

  /* Toute la bande est cliquable ; la date reste au-dessus pour garder son infobulle. */
  .summary::after {
    content: "";
    position: absolute;
    inset: 0;
  }

  .summary:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  /* Cadre de la ligne sélectionnée : un seul, de la colonne Graph à la dernière colonne visible (la grille suit les colonnes masquées). */
  .frame {
    position: absolute;
    grid-column: 2 / -1;
    grid-row: 1;
    inset: 2px 0;
    box-sizing: border-box;
    border: 2px solid var(--focus);
    background: var(--selection);
    box-shadow: var(--halo-frame);
    pointer-events: none;
  }

  /* Le fond du cadre passe sous la bande : elle ne le recouvre pas de sa teinte (la sélection l'emporte sur un résultat de recherche). */
  .band:has(.summary[aria-current="true"]),
  .row:has(.summary[aria-current="true"]) .band-graph {
    background: transparent;
  }

  .refs {
    position: relative;
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
    padding-left: 8px;
  }

  /* Étiquette prioritaire et « +n » : la cellule se rétrécit, le nom de l'étiquette est coupé en fin par « … ». */
  .labels {
    position: relative;
    display: flex;
    flex: 0 1 auto;
    gap: 6px;
    align-items: center;
    min-width: 0;
    border-radius: 5px;
  }

  .labels:focus-visible,
  .author:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .more {
    flex: none;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    line-height: 16px;
  }

  /* Étiquettes entières, empilées par-dessus le graphe ; la première recouvre exactement l'étiquette de la colonne. */
  .floating {
    position: absolute;
    top: -5px;
    left: -5px;
    z-index: 4;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
    padding: 4px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface-raised);
    box-shadow: 0 4px 16px color-mix(in srgb, var(--surface) 60%, transparent);
  }

  .wire {
    flex: 1 0 8px;
    height: 1px;
    background: var(--border-strong);
    /* Lueur du Halo de la colonne des refs, en lumière extérieure le long du fil (`none` hors du thème sombre ou Halo décoché). */
    color: var(--lane);
    box-shadow: var(--halo-refs);
  }

  .wire-line {
    stroke: var(--border-strong);
    stroke-width: 1;
  }

  .muted {
    color: var(--muted);
    font-size: 12px;
  }

  .date,
  .who {
    position: relative;
    z-index: 1;
    white-space: nowrap;
  }

  .who {
    min-width: 0;
  }

  /* Infobulle ouverte : le nom passe au-dessus de l'en-tête collant (z-index 2), qui sinon la couvre. */
  .who:hover,
  .who:focus-within {
    z-index: 5;
  }

  .author {
    display: block;
  }

  .tooltip {
    position: absolute;
    top: 50%;
    right: 100%;
    z-index: 3;
    transform: translateY(-50%);
    padding: 3px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    white-space: nowrap;
  }

  /* Infobulle de l'auteur : au-dessus du nom, bord gauche sur la colonne Auteur, le message reste visible. */
  .who .tooltip {
    top: auto;
    right: auto;
    bottom: 100%;
    left: 0;
    transform: none;
  }

  /* Infobulle du nœud : dans la colonne du graphe de la ligne, hors de `.lanes` qui rogne ; au-dessus du nœud (haut à 5 px), au-dessus de l'en-tête collant. */
  .node-tip {
    grid-column: 2;
    grid-row: 1;
    top: auto;
    right: auto;
    bottom: calc(100% - 5px);
    z-index: 5;
    transform: none;
  }

  .node-slot:focus-visible {
    border-radius: 50%;
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .sha {
    font-family: var(--font-mono);
  }

  .menu {
    position: fixed;
    z-index: 10;
    min-width: 150px;
    padding: 4px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: var(--surface-raised);
    box-shadow: 0 4px 16px color-mix(in srgb, var(--surface) 60%, transparent);
  }

  .menu button {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    padding: 5px 8px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    text-align: left;
  }

  .menu button:hover:not([aria-disabled="true"]) {
    background: var(--selection);
  }

  .menu button[aria-disabled="true"] {
    color: var(--muted);
    cursor: default;
  }

  .note {
    margin: 4px 0 0;
    padding: 6px 8px 2px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
  }

  .check {
    width: 1em;
  }

  .hint {
    padding: 8px 12px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
