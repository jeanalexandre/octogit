<script lang="ts">
  import Bug from "@lucide/svelte/icons/bug";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import GitBranch from "@lucide/svelte/icons/git-branch";
  import GitBranchPlus from "@lucide/svelte/icons/git-branch-plus";
  import type { Snippet } from "svelte";
  import type { RefView } from "../bindings";
  import ActionSquare from "./ActionSquare.svelte";
  import ReasonTip from "./ReasonTip.svelte";

  /**
   * `Toolbar` en deux lignes. Ligne 1 : `repo` (sélecteur de dépôt), le sélecteur de branche (liste filtrable des
   * branches locales et des `origin/…`, choix = checkout), puis à droite `status`. Ligne 2 : les cinq boutons
   * d'action centrés, `before` (Fetch / Pull, Push), Branch, `after` (Stash, Pop), et `search` à droite. Ligne 1, tout
   * à droite après `status` : l'icône « Report a bug » quand `onreportbug` est donné.
   */
  let {
    refs,
    onselect,
    onbranch,
    onreportbug,
    operationBlocked = false,
    repo,
    status,
    before,
    after,
    search,
  }: {
    /** Ligne 1, avant le sélecteur de branche. */
    repo?: Snippet;
    /** Ligne 1, à droite : fraîcheur du fetch, avance / retard, profil, thème. */
    status?: Snippet;
    /** Ligne 2, avant Branch : Fetch / Pull, Push. */
    before?: Snippet;
    /** Ligne 2, après Branch : Stash, Pop. */
    after?: Snippet;
    /** Ligne 2, à droite des boutons. */
    search?: Snippet;
    /** Un merge, un rebase, un cherry-pick ou un revert est en cours : sélecteur (checkout) et Branch désactivés. */
    operationBlocked?: boolean;
    refs: RefView[];
    /** Un choix dans la liste : le nom de la branche (le checkout est fait par l'appelant). */
    onselect: (name: string) => void;
    /** Clic sur Branch : demande la saisie du nom d'une branche à créer sur le sommet de la courante. */
    onbranch?: () => void;
    /** Clic sur l'icône « Report a bug » (ligne 1, à droite) : ouvre `ReportBugDialog`. Absent : pas d'icône. */
    onreportbug?: () => void;
  } = $props();

  let bugHovered = $state(false);
  let bugFocused = $state(false);
  const uid = $props.id();
  const bugTipId = `report-bug-tip-${uid}`;

  let open = $state(false);
  let filter = $state("");
  let active = $state(0);
  let host: HTMLElement | undefined = $state();
  let trigger: HTMLButtonElement | undefined = $state();

  const current = $derived(refs.find((r) => r.kind === "branch" && r.current)?.name ?? null);
  /** Branches locales puis `origin/…`, par ordre alphabétique dans chaque groupe. */
  const branches = $derived(
    (["branch", "remote"] as const).flatMap((kind) =>
      refs
        .filter((r) => r.kind === kind)
        .map((r) => r.name)
        .sort((a, b) => a.localeCompare(b)),
    ),
  );
  const matches = $derived(
    branches.filter((name) => name.toLowerCase().includes(filter.trim().toLowerCase())),
  );

  function show() {
    open = true;
    filter = "";
    active = 0;
  }

  function close(refocus: boolean) {
    open = false;
    if (refocus) trigger?.focus();
  }

  function choose(name: string) {
    close(true);
    if (!operationBlocked) onselect(name);
  }

  /** Une opération détectée pendant que la liste est ouverte la referme : plus aucun choix ne lance de checkout. */
  $effect(() => {
    if (operationBlocked) open = false;
  });

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (matches.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      active = (active + step + matches.length) % matches.length;
    } else if (event.key === "Enter") {
      event.preventDefault();
      const name = matches[active];
      if (name !== undefined) choose(name);
    }
  }

  /** Un appui hors du sélecteur ferme la liste. */
  function onpointerdown(event: PointerEvent) {
    if (open && !host?.contains(event.target as Node)) close(false);
  }
</script>

<svelte:window {onpointerdown} />

<div class="toolbar">
  <div class="row1">
    {@render repo?.()}
    <div class="branches" bind:this={host}>
      <ReasonTip reason={operationBlocked ? "Operation in progress." : null} placement="below">
        {#snippet children(tip)}
          <button
            type="button"
            class="trigger"
            bind:this={trigger}
            aria-disabled={operationBlocked ? "true" : undefined}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label="Switch branch: {current ?? 'no branch'}"
            {...tip}
            onclick={() => {
              if (operationBlocked) return;
              if (open) close(false);
              else show();
            }}
          >
            <GitBranch size={16} strokeWidth={1.8} aria-hidden="true" />
            <span class="current">{current ?? "No branch"}</span>
            <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        {/snippet}
      </ReasonTip>
      {#if open}
        <div class="popover">
          <input
            type="text"
            role="combobox"
            aria-label="Filter branches"
            aria-expanded="true"
            aria-controls="branch-options"
            aria-activedescendant={matches[active] === undefined
              ? undefined
              : `branch-option-${active}`}
            autocomplete="off"
            spellcheck="false"
            placeholder="Filter branches"
            use:focusOnMount
            value={filter}
            oninput={(event) => {
              filter = event.currentTarget.value;
              active = 0;
            }}
            {onkeydown}
          />
          <div class="options" id="branch-options" role="listbox" aria-label="Branches">
            {#each matches as name, i (name)}
              <button
                type="button"
                role="option"
                id="branch-option-{i}"
                class="option"
                class:active={i === active}
                aria-selected={i === active}
                tabindex="-1"
                onclick={() => choose(name)}
              >
                {name}
              </button>
            {:else}
              <p class="empty">No matching branch</p>
            {/each}
          </div>
        </div>
      {/if}
    </div>
    <div class="status">
      {@render status?.()}
      {#if onreportbug}
        <span
          class="tip-wrap"
          role="presentation"
          onmouseenter={() => (bugHovered = true)}
          onmouseleave={() => (bugHovered = false)}
        >
          <button
            type="button"
            class="report-bug"
            aria-label="Report a bug"
            aria-describedby={bugHovered || bugFocused ? bugTipId : undefined}
            onfocus={() => (bugFocused = true)}
            onblur={() => (bugFocused = false)}
            onclick={() => onreportbug?.()}
          >
            <Bug size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {#if bugHovered || bugFocused}
            <span role="tooltip" class="tooltip" id={bugTipId}>Report a bug</span>
          {/if}
        </span>
      {/if}
    </div>
  </div>
  <div class="row2">
    <div class="actions" role="group" aria-label="Actions">
      {@render before?.()}
      <ActionSquare
        label="Branch"
        data-branch-button
        inactive={current === null || operationBlocked}
        reason={operationBlocked ? "Operation in progress." : null}
        onclick={() => {
          close(false);
          if (!operationBlocked) onbranch?.();
        }}
      >
        {#snippet icon()}<GitBranchPlus size={16} strokeWidth={1.8} />{/snippet}
      </ActionSquare>
      {@render after?.()}
    </div>
    <div class="search">{@render search?.()}</div>
  </div>
</div>

<style>
  .toolbar {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Ligne 1 : dépôt, branche, puis à droite fraîcheur du fetch, avance / retard, profil, thème. */
  .row1 {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .status {
    display: flex;
    align-items: center;
    flex: none;
    gap: 16px;
    margin-left: auto;
  }

  .tip-wrap {
    position: relative;
    display: inline-flex;
  }

  /* Icône seule, comme celles de `ThemeSwitch`. */
  .report-bug {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
  }

  .report-bug:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
    box-shadow: var(--halo-focus);
  }

  /* Sous l'icône, alignée sur son bord droit : l'icône est collée au bord droit de la fenêtre. */
  .tip-wrap .tooltip {
    position: absolute;
    top: calc(100% + 2px);
    right: 0;
    z-index: 30;
    padding: 3px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 12px;
    white-space: nowrap;
    pointer-events: none;
  }

  /* Ligne 2 : cinq boutons centrés, la recherche à droite. */
  .row2 {
    display: grid;
    /* Colonnes latérales égales (`1fr` : au moins la largeur de la recherche), donc le groupe reste centré. */
    grid-template-columns: 1fr auto 1fr;
    align-items: start;
  }

  .actions {
    grid-column: 2;
    display: flex;
    gap: 6px;
  }

  .search {
    grid-column: 3;
    justify-self: end;
    margin-left: 8px;
    align-self: center;
  }

  .branches {
    position: relative;
    display: inline-flex;
    flex: none;
  }

  .trigger[aria-disabled="true"] {
    color: var(--muted);
    cursor: default;
  }

  .trigger {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    max-width: 220px;
    padding: 2px 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .trigger:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .current {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .popover {
    position: absolute;
    z-index: 20;
    top: calc(100% + 4px);
    left: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-sizing: border-box;
    width: 280px;
    padding: 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface-raised);
    font-size: 13px;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
  }

  .options {
    display: flex;
    flex-direction: column;
    max-height: 260px;
    overflow-y: auto;
  }

  .option {
    display: block;
    padding: 3px 8px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .option:hover,
  .option.active {
    background: var(--selection);
  }

  .empty {
    margin: 0;
    padding: 3px 8px;
    color: var(--muted);
  }
</style>
