<script lang="ts">
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Archive from "@lucide/svelte/icons/archive";
  import Cloud from "@lucide/svelte/icons/cloud";
  import GitBranch from "@lucide/svelte/icons/git-branch";
  import PanelLeftClose from "@lucide/svelte/icons/panel-left-close";
  import PanelLeftOpen from "@lucide/svelte/icons/panel-left-open";
  import Tag from "@lucide/svelte/icons/tag";
  import TreePine from "@lucide/svelte/icons/tree-pine";
  import { untrack } from "svelte";
  import type { CommitView, RefView, WorktreeView } from "../bindings";
  import type { InlineInput } from "../branchInput";
  import RefLabel from "./RefLabel.svelte";
  import { isMenuKey, menuEventAt } from "../menuKey";
  import { ROW_HEIGHT, clampHeight, defaultHeight, visibleRows } from "../sectionHeight";
  import {
    buildSections,
    type RefNode,
    type SidebarSection,
    type TreeNode,
    type WorktreeNode,
  } from "../sidebarTree";
  import { worktreeHead, worktreeTitle } from "../worktrees";
  import { withEmoji } from "../gitmoji";

  let {
    refs,
    commits = [],
    worktrees = [],
    onworktreeopen,
    onworktreecontextmenu,
    stashTitles,
    collapsed = [],
    sectionHeights = {},
    collapsedSections = [],
    openId = 0,
    panelCollapsed = false,
    ontoggle,
    onheight,
    onsectiontoggle,
    onpaneltoggle,
    onrefclick,
    selectedRef = null,
    onrefdblclick,
    onrefcontextmenu,
    checkoutStarts = 0,
    renaming = null,
  }: {
    /** Rename lancé depuis cette barre : le champ de saisie en ligne prend la place de la ligne de la branche `name`. */
    renaming?: ({ name: string } & InlineInput) | null;
    /** Clic sur une branche locale ou une `origin/…` : sa sélection comme branche qui reçoit (le parent bascule). */
    onrefclick?: (name: string) => void;
    /** Branche sélectionnée comme celle qui reçoit : marquée par `aria-pressed` et un marqueur, pas seulement la couleur. */
    selectedRef?: string | null;
    /** Augmente à chaque checkout lancé, d'où qu'il vienne (dont le `RefContextMenu`) : il ferme le volet flottant. */
    checkoutStarts?: number;
    /** Double-clic (ou Entrée) sur une branche locale ou une `origin/…` : son checkout ; il ferme le volet flottant. */
    onrefdblclick?: (name: string) => void;
    /** Clic droit, touche menu ou Maj+F10 sur une branche locale ou une `origin/…` : son `RefContextMenu`. */
    onrefcontextmenu?: (name: string, event: MouseEvent) => void;
    refs: RefView[];
    /** Commits du graphe : leurs dates ordonnent les tags et les stashes. */
    commits?: Pick<CommitView, "id" | "timestamp">[];
    /** Worktrees du dépôt, section Worktrees : vide quand le principal est seul. */
    worktrees?: WorktreeView[];
    /** Double-clic (ou Entrée) sur un worktree : son chemin ; il ferme le volet flottant. */
    onworktreeopen?: (path: string) => void;
    /** Clic droit, touche menu ou Maj+F10 sur un worktree : son chemin. */
    onworktreecontextmenu?: (path: string, event: MouseEvent) => void;
    /** Résumé du commit de chaque stash, par nom de stash. */
    stashTitles: Record<string, string>;
    /** Clés des dossiers repliés (mémorisées par dépôt) ; les autres sont dépliés. */
    collapsed?: string[];
    /** Hauteurs réglées (pixels, par identifiant de section, communes à tous les dépôts) ; sans entrée : hauteur par défaut. */
    sectionHeights?: Record<string, number>;
    /** Identifiants des sections repliées (communs à tous les dépôts). */
    collapsedSections?: string[];
    /** Change à chaque ouverture d'un dépôt : les hauteurs par défaut sont alors recalculées, pas avant. */
    openId?: string | number;
    /** Un clic sur un dossier : sa clé et son nouvel état. */
    ontoggle?: (key: string, collapsed: boolean) => void;
    /** Fin d'un glisser ou geste clavier sur le bord bas : la hauteur réglée, ou `null` (retour au défaut). */
    onheight?: (section: string, height: number | null) => void;
    /** Un clic sur l'en-tête d'une section : son identifiant et son nouvel état. */
    onsectiontoggle?: (section: string, collapsed: boolean) => void;
    /** Le panneau est replié en bande d'icônes (commun à tous les dépôts). */
    panelCollapsed?: boolean;
    /** Un clic sur le bouton en tête du panneau ou de la bande : son nouvel état. */
    onpaneltoggle?: (collapsed: boolean) => void;
  } = $props();

  const sections = $derived(buildSections(refs, commits, worktrees));

  /** Repart de la préférence, puis suit les clics (le parent la mémorise aussi). */
  let panelFolded = $derived(panelCollapsed);
  /** Section ouverte dans le volet flottant de la bande, ou `null`. */
  let flyId: string | null = $state(null);
  const flySection = $derived(sections.find((s) => s.id === flyId));
  let host: HTMLElement | undefined = $state();

  function setPanelFolded(next: boolean) {
    panelFolded = next;
    flyId = null;
    onpaneltoggle?.(next);
  }

  function nodeKey(node: TreeNode): string {
    if (node.type === "folder") return `d:${node.key}`;
    return node.type === "worktree" ? `w:${node.worktree.path}` : `r:${node.ref.name}`;
  }

  function iconOf(id: string) {
    if (id === "local") return GitBranch;
    if (id === "worktrees") return TreePine;
    if (id === "tags") return Tag;
    if (id === "stashes") return Archive;
    return Cloud;
  }

  /** Ferme le volet et rend le focus à l'icône de sa section (Échap, checkout depuis le volet). */
  function closeFly() {
    if (flyId === null) return;
    const id = flyId;
    flyId = null;
    const icons = Array.from(host?.querySelectorAll<HTMLElement>("[data-section]") ?? []);
    icons.find((el) => el.dataset.section === id)?.focus();
  }

  let seenStarts = untrack(() => checkoutStarts);
  $effect(() => {
    const starts = checkoutStarts;
    if (starts === seenStarts) return;
    seenStarts = starts;
    untrack(closeFly);
  });

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") closeFly();
  }

  /** Checkout d'une branche : lancé depuis le volet flottant, il le ferme ; depuis le panneau déplié, rien ne se ferme. */
  function checkout(name: string) {
    closeFly();
    onrefdblclick?.(name);
  }

  /** Entrée : checkout, comme le double-clic. Touche menu ou Maj+F10 : le menu de la branche, comme le clic droit. */
  function onrowkeydown(event: KeyboardEvent, name: string) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      checkout(name);
    } else if (isMenuKey(event)) {
      event.preventDefault();
      onrefcontextmenu?.(name, menuEventAt(event.currentTarget as Element));
    }
  }

  function openWorktree(path: string) {
    closeFly();
    onworktreeopen?.(path);
  }

  /** Mêmes touches que la ligne d'une branche : Entrée ouvre le worktree, la touche menu ou Maj+F10 son menu. */
  function onworktreekeydown(event: KeyboardEvent, path: string) {
    if (event.key === "Enter") {
      event.preventDefault();
      openWorktree(path);
    } else if (isMenuKey(event)) {
      event.preventDefault();
      onworktreecontextmenu?.(path, menuEventAt(event.currentTarget as Element));
    }
  }

  /** Un appui hors de la bande et du volet ferme le volet. */
  function onpointerdown(event: PointerEvent) {
    if (flyId !== null && !host?.contains(event.target as Node)) flyId = null;
  }

  /** Repart de `collapsed` à chaque changement de dépôt, puis suit les clics. */
  let closed: string[] = $derived([...collapsed]);
  /** Repart des préférences, puis suit les gestes (le parent les mémorise aussi). */
  let heights: Record<string, number> = $derived({ ...sectionHeights });
  let folded: string[] = $derived([...collapsedSections]);

  function toggle(key: string) {
    const nowCollapsed = !closed.includes(key);
    closed = nowCollapsed ? [...closed, key] : closed.filter((k) => k !== key);
    ontoggle?.(key, nowCollapsed);
  }

  function toggleSection(id: string) {
    const nowCollapsed = !folded.includes(id);
    folded = nowCollapsed ? [...folded, id] : folded.filter((k) => k !== id);
    onsectiontoggle?.(id, nowCollapsed);
  }

  /**
   * Hauteurs par défaut, figées : calculées à l'ouverture d'un dépôt (et quand les dossiers repliés
   * du dépôt sont lus), pas à chaque fetch. Une section qui apparaît plus tard reçoit la sienne.
   */
  let defaults: Record<string, number> = $state({});
  let lastOpen: unknown = undefined;
  let lastCollapsed = "";
  $effect.pre(() => {
    const list = sections;
    const open = openId;
    const saved = collapsed.join("\n");
    untrack(() => {
      const reset = open !== lastOpen || saved !== lastCollapsed;
      lastOpen = open;
      lastCollapsed = saved;
      const next: Record<string, number> = reset ? {} : { ...defaults };
      for (const section of list) {
        if (reset || !(section.id in next)) next[section.id] = fallback(section);
      }
      defaults = next;
    });
  });

  function fallback(section: SidebarSection): number {
    return defaultHeight(visibleRows(section.nodes, closed));
  }

  /** Amène la branche courante en vue dans sa section, à l'ouverture du dépôt. */
  let nav: HTMLElement | undefined = $state();
  $effect(() => {
    void openId;
    void collapsed.join("\n");
    untrack(() => {
      const row = nav?.querySelector<HTMLElement>(".items [aria-current='true']");
      const box = row?.closest<HTMLElement>(".items");
      if (!row || !box) return;
      const rowRect = row.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      if (rowRect.bottom > boxRect.bottom) box.scrollTop += rowRect.bottom - boxRect.bottom;
      else if (rowRect.top < boxRect.top) box.scrollTop -= boxRect.top - rowRect.top;
    });
  });

  /** Glisser en cours : la hauteur suit le pointeur, rien n'est écrit avant la fin. */
  let drag: {
    id: string;
    startY: number;
    startHeight: number;
    rows: number;
    height: number;
  } | null = $state(null);

  function heightOf(section: SidebarSection): number {
    if (drag?.id === section.id) return drag.height;
    return heights[section.id] ?? defaults[section.id] ?? fallback(section);
  }

  function startDrag(event: PointerEvent, section: SidebarSection) {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const height = heightOf(section);
    drag = {
      id: section.id,
      startY: event.clientY,
      startHeight: height,
      rows: visibleRows(section.nodes, closed),
      height,
    };
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) return;
    drag.height = clampHeight(drag.startHeight + event.clientY - drag.startY, drag.rows);
  }

  function endDrag() {
    if (!drag) return;
    const { id, height, startHeight } = drag;
    drag = null;
    if (height === startHeight) return;
    heights = { ...heights, [id]: height };
    onheight?.(id, height);
  }

  function resetHeight(section: SidebarSection) {
    heights = Object.fromEntries(Object.entries(heights).filter(([id]) => id !== section.id));
    defaults = { ...defaults, [section.id]: fallback(section) };
    onheight?.(section.id, null);
  }

  function keyResize(event: KeyboardEvent, section: SidebarSection) {
    const step = event.key === "ArrowDown" ? ROW_HEIGHT : event.key === "ArrowUp" ? -ROW_HEIGHT : 0;
    if (step === 0) return;
    event.preventDefault();
    const height = clampHeight(heightOf(section) + step, visibleRows(section.nodes, closed));
    heights = { ...heights, [section.id]: height };
    onheight?.(section.id, height);
  }
</script>

<svelte:window {onkeydown} {onpointerdown} />

{#snippet rowBody(node: RefNode)}
  <span class="mark" aria-hidden="true">{node.ref.current ? "●" : ""}</span>
  <span class="name" class:whole={node.ref.kind === "stash" && !!stashTitles[node.ref.name]}>
    {node.text}
  </span>
  {#if selectedRef === node.ref.name}<span class="recv" data-receiving aria-hidden="true">
      ▸
    </span>{/if}
  {#if node.ref.kind === "stash" && stashTitles[node.ref.name]}
    <span class="note">{withEmoji(stashTitles[node.ref.name])}</span>
  {:else if node.ref.kind === "branch" && !node.ref.upstream}
    <!-- Locale sans suivi (jamais publiée ou suivi retiré par « Delete from origin ») : Git ne les distingue pas. -->
    <span class="note keep">Not published</span>
  {/if}
{/snippet}

{#snippet worktreeRow({ worktree, text }: WorktreeNode)}
  <div
    class="item branch"
    class:current={worktree.current}
    class:missing={worktree.missing}
    role="button"
    tabindex="0"
    data-worktree={worktree.path}
    title={worktreeTitle(worktree)}
    aria-current={worktree.current ? "true" : undefined}
    aria-disabled={worktree.missing ? "true" : undefined}
    ondblclick={() => openWorktree(worktree.path)}
    oncontextmenu={(event) => onworktreecontextmenu?.(worktree.path, event)}
    onkeydown={(event) => onworktreekeydown(event, worktree.path)}
  >
    <span class="mark" aria-hidden="true">{worktree.current ? "●" : ""}</span>
    <span class="name">{text}</span>
    <span class="note">{worktreeHead(worktree)}</span>
  </div>
{/snippet}

{#snippet nodes(list: TreeNode[], depth: number)}
  {#each list as node (nodeKey(node))}
    {#if node.type === "worktree"}
      {@render worktreeRow(node)}
    {:else if node.type === "folder"}
      {@const open = !closed.includes(node.key)}
      <button
        type="button"
        class="folder"
        aria-expanded={open}
        style="padding-left: {6 + depth * 12}px"
        onclick={() => toggle(node.key)}
      >
        <span class="chevron" aria-hidden="true">
          {#if open}<ChevronDown size={16} strokeWidth={1.8} />{:else}<ChevronRight
              size={16}
              strokeWidth={1.8}
            />{/if}
        </span>
        <span class="name">{node.name} · {node.count}</span>
      </button>
      {#if open}{@render nodes(node.children, depth + 1)}{/if}
    {:else}
      {#if renaming && node.ref.kind === "branch" && node.ref.name === renaming.name}
        <!-- Rename depuis la barre latérale : le champ prend la place de la ligne de la branche. -->
        <div class="item renaming" style="padding-left: {6 + depth * 12}px">
          <RefLabel name="" variant="synced" input={renaming} flow />
        </div>
      {:else if node.ref.kind === "branch" || node.ref.kind === "remote"}
        <!-- Une branche locale ou une `origin/…` porte les gestes de checkout (tags et stashes : aucun, ils ne détachent jamais HEAD). -->
        <div
          class="item branch"
          role="button"
          tabindex="0"
          data-ref-name={node.ref.name}
          aria-current={node.ref.current ? "true" : undefined}
          aria-pressed={selectedRef === node.ref.name}
          class:current={node.ref.current}
          class:receiving={selectedRef === node.ref.name}
          style="padding-left: {6 + depth * 12}px"
          onclick={(event) => {
            if (event.detail <= 1) onrefclick?.(node.ref.name);
          }}
          ondblclick={() => checkout(node.ref.name)}
          oncontextmenu={(event) => onrefcontextmenu?.(node.ref.name, event)}
          onkeydown={(event) => onrowkeydown(event, node.ref.name)}
        >
          {@render rowBody(node)}
        </div>
      {:else if node.ref.kind === "stash"}
        <!-- Un stash n'a pas de checkout : seulement son menu (Apply, Pop, Drop). -->
        <div
          class="item stash"
          role="button"
          aria-label={node.ref.name}
          tabindex="0"
          style="padding-left: {6 + depth * 12}px"
          oncontextmenu={(event) => onrefcontextmenu?.(node.ref.name, event)}
          onkeydown={(event) => {
            if (event.target !== event.currentTarget || !isMenuKey(event)) return;
            event.preventDefault();
            onrefcontextmenu?.(node.ref.name, menuEventAt(event.currentTarget as Element));
          }}
        >
          {@render rowBody(node)}
        </div>
      {:else if node.ref.kind === "tag"}
        <!-- Un tag n'a pas de checkout : seulement son menu (Push tag, Delete tag). -->
        <div
          class="item stash"
          role="button"
          aria-label={node.ref.name}
          tabindex="0"
          style="padding-left: {6 + depth * 12}px"
          oncontextmenu={(event) => onrefcontextmenu?.(node.ref.name, event)}
          onkeydown={(event) => {
            if (event.target !== event.currentTarget || !isMenuKey(event)) return;
            event.preventDefault();
            onrefcontextmenu?.(node.ref.name, menuEventAt(event.currentTarget as Element));
          }}
        >
          {@render rowBody(node)}
        </div>
      {:else}
        <div
          class="item"
          aria-current={node.ref.current ? "true" : undefined}
          class:current={node.ref.current}
          style="padding-left: {6 + depth * 12}px"
        >
          {@render rowBody(node)}
        </div>
      {/if}
    {/if}
  {/each}
{/snippet}

{#snippet block(section: SidebarSection)}
  {@const open = !folded.includes(section.id)}
  <h2>
    <button
      type="button"
      class="section-toggle"
      aria-expanded={open}
      onclick={() => toggleSection(section.id)}
    >
      <span class="chevron" aria-hidden="true">
        {#if open}<ChevronDown size={16} strokeWidth={1.8} />{:else}<ChevronRight
            size={16}
            strokeWidth={1.8}
          />{/if}
      </span>
      <span>{section.title} · {section.count}</span>
    </button>
  </h2>
  {#if open && section.nodes.length > 0}
    <div class="items" style:height="{heightOf(section)}px">
      {@render nodes(section.nodes, 0)}
    </div>
    <!-- Un séparateur focusable (valeurs, flèches) est un « window splitter » d'ARIA 1.2 : un widget, que la règle de Svelte ne reconnaît pas. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="grip"
      class:dragging={drag?.id === section.id}
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize {section.title}"
      aria-valuemin={ROW_HEIGHT}
      aria-valuemax={Math.max(visibleRows(section.nodes, closed), 1) * ROW_HEIGHT}
      aria-valuenow={heightOf(section)}
      tabindex="0"
      onpointerdown={(event) => startDrag(event, section)}
      onpointermove={moveDrag}
      onpointerup={endDrag}
      onpointercancel={endDrag}
      ondblclick={() => resetHeight(section)}
      onkeydown={(event) => keyResize(event, section)}
    ></div>
  {/if}
{/snippet}

{#if panelFolded}
  <div class="host" bind:this={host}>
    <nav class="strip" aria-label="Branches">
      <button
        type="button"
        class="tool"
        aria-label="Expand branches panel"
        title="Expand branches panel"
        onclick={() => setPanelFolded(false)}
      >
        <PanelLeftOpen size={16} strokeWidth={1.8} />
      </button>
      {#each sections as section (section.id)}
        {@const Icon = iconOf(section.id)}
        <button
          type="button"
          class="tool"
          class:active={flyId === section.id}
          data-section={section.id}
          aria-label={section.title}
          title={section.title}
          aria-expanded={flyId === section.id}
          onclick={() => (flyId = flyId === section.id ? null : section.id)}
        >
          <Icon size={16} strokeWidth={1.8} />
        </button>
      {/each}
    </nav>
    {#if flySection}
      <section class="flyout" data-flyout aria-label={flySection.title}>
        {@render block(flySection)}
      </section>
    {/if}
  </div>
{:else}
  <nav class="sidebar" aria-label="Branches" bind:this={nav}>
    <div class="head">
      <button
        type="button"
        class="tool"
        aria-label="Collapse branches panel"
        title="Collapse branches panel"
        onclick={() => setPanelFolded(true)}
      >
        <PanelLeftClose size={16} strokeWidth={1.8} />
      </button>
    </div>
    {#each sections as section (section.id)}
      {@render block(section)}
    {/each}
  </nav>
{/if}

<style>
  .sidebar {
    box-sizing: border-box;
    width: 230px;
    padding: 10px;
    overflow-y: auto;
    background: var(--surface-raised);
    border-right: 1px solid var(--border);
    font-size: 13px;
  }

  .head {
    display: flex;
    justify-content: flex-end;
  }

  /* Bande repliée : une icône par section ; le volet flotte par-dessus le graphe sans prendre de place. */
  .host {
    position: relative;
    flex: none;
    width: 44px;
  }

  .strip {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: center;
    height: 100%;
    padding: 10px 0;
    overflow-y: auto;
    background: var(--surface-raised);
    border-right: 1px solid var(--border);
  }

  .tool {
    display: inline-flex;
    width: 32px;
    height: 32px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }

  .tool:hover,
  .tool.active {
    background: var(--selection);
    color: var(--ink);
  }

  .tool:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .flyout {
    position: absolute;
    z-index: 10;
    top: 0;
    left: 100%;
    box-sizing: border-box;
    width: 230px;
    max-height: 100%;
    padding: 10px;
    overflow-y: auto;
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    border-left: 0;
    border-radius: 0 6px 6px 0;
    font-size: 13px;
  }

  h2 {
    margin: 12px 0 4px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
  }

  h2:first-child {
    margin-top: 0;
  }

  .head + h2 {
    margin-top: 4px;
  }

  .section-toggle {
    display: flex;
    width: 100%;
    gap: 2px;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-transform: inherit;
    cursor: pointer;
  }

  .section-toggle:focus-visible,
  .grip:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  /* Une section prend la hauteur donnée par le script et défile seule ; une ligne fait toujours `ROW_HEIGHT`. */
  .items {
    box-sizing: border-box;
    overflow-y: auto;
  }

  /* Bord bas de la section : trait fin, zone à saisir plus haute que le trait. */
  .grip {
    box-sizing: border-box;
    height: 8px;
    margin-top: 2px;
    border-bottom: 1px solid var(--border);
    cursor: row-resize;
    touch-action: none;
  }

  .grip:hover,
  .grip.dragging {
    border-bottom-color: var(--focus);
  }

  .item {
    box-sizing: border-box;
    display: flex;
    gap: 4px;
    align-items: center;
    height: 24px;
    padding: 0 6px;
    border-radius: 4px;
  }

  /* Ligne en saisie : hauteur libre, le champ en haut et le message dessous poussent les lignes suivantes au lieu de les recouvrir. */
  .item.renaming {
    height: auto;
    min-height: 24px;
    align-items: flex-start;
    padding-top: 1px;
    padding-bottom: 1px;
  }

  .item.branch:focus-visible,
  .item.stash:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .item.current {
    background: var(--selection);
    font-weight: 600;
  }

  /* Worktree dont le dossier a disparu : atténué, le contraste du texte reste tenu. */
  .item.missing {
    color: var(--muted);
  }

  /* Branche qui reçoit : contour et marqueur « ▸ », pas la couleur seule. */
  .item.receiving {
    outline: 1.5px solid var(--border-strong);
    outline-offset: -1.5px;
    text-decoration: underline;
  }

  .recv {
    flex: none;
    margin-left: auto;
  }

  .folder {
    box-sizing: border-box;
    display: flex;
    width: 100%;
    height: 24px;
    gap: 2px;
    align-items: center;
    padding: 0 6px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .folder:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .chevron {
    display: inline-flex;
    flex: none;
    color: var(--muted);
  }

  .mark {
    width: 0.8em;
    flex: none;
    font-size: 8px;
  }

  .name,
  .note {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Avec une note (stash), le nom est l'identifiant de la ref : il reste entier, la note se tronque. */
  .name.whole {
    flex: none;
  }

  /* « Not published » reste entière : c'est le nom qui se tronque. */
  .note.keep {
    flex: none;
  }

  .name {
    min-width: 0;
  }

  .note {
    min-width: 0;
    color: var(--muted);
    font-size: 12px;
  }
</style>
