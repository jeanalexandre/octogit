<script lang="ts">
  import ArrowDownToLine from "@lucide/svelte/icons/arrow-down-to-line";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import GitPullRequestArrow from "@lucide/svelte/icons/git-pull-request-arrow";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import type { SyncAction } from "../bindings";
  import ActionSquare from "./ActionSquare.svelte";
  import ErrorDetails from "./ErrorDetails.svelte";

  /**
   * Carré de 56 px de la `Toolbar` : le libellé de l'action par défaut (« Fetch » ou « Pull », un clic la lance) et,
   * dans son coin bas droit, un chevron à part qui ouvre le menu du choix de l'action par défaut (sans rien lancer).
   */
  let {
    action,
    busy = false,
    published = true,
    notice = null,
    onrun,
    onchoose,
    operationBlocked = false,
  }: {
    /** Un merge, un rebase, un cherry-pick ou un revert est en cours : Fetch All et Pull sont désactivés. */
    operationBlocked?: boolean;
    /** Action par défaut, commune à tous les dépôts. */
    action: SyncAction;
    /** Un Fetch All ou un Pull est en cours : progression dans le bouton, non relançable. */
    busy?: boolean;
    /** La branche courante suit une branche distante ; sinon (« Not published ») les Pull ne s'exécutent pas. */
    published?: boolean;
    /** Message d'une ligne du dernier refus ou échec d'un Pull (divergence, conflit abandonné…), ou `null`. */
    notice?: string | null;
    /** Clic sur le bouton : lance l'action par défaut. */
    onrun: () => void;
    /** Une entrée du menu est cochée : elle devient l'action par défaut. */
    onchoose?: (action: SyncAction) => void;
  } = $props();

  const entries: { action: SyncAction; label: string }[] = [
    { action: "fetchAll", label: "Fetch All" },
    { action: "pullFfOnly", label: "Pull (fast-forward only)" },
    { action: "pullRebase", label: "Pull (rebase)" },
  ];

  let open = $state(false);
  let root: HTMLElement | undefined = $state();
  let arrow: HTMLButtonElement | undefined = $state();

  const isPull = $derived(action !== "fetchAll");
  /** Fetch All : « Fetch » ; l'un ou l'autre Pull : « Pull », sans les distinguer. */
  const label = $derived(busy ? (isPull ? "Pulling…" : "Fetching…") : isPull ? "Pull" : "Fetch");
  /** Un Pull sur une branche non publiée : seule l'exécution est grisée, avec sa raison (Fetch All reste actif). */
  const unavailable = $derived(operationBlocked || (isPull && !published));
  /** « Operation in progress. » passe avant « Branch not published. ». */
  const reason = $derived(operationBlocked ? "Operation in progress." : "Branch not published.");
  const inactive = $derived(busy || unavailable);

  function choose(next: SyncAction) {
    open = false;
    onchoose?.(next);
    arrow?.focus();
  }

  function onmenukeydown(event: KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...(root?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(at + step + items.length) % items.length]?.focus();
  }

  $effect(() => {
    if (!open) return;
    root?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
  });
</script>

<svelte:window
  onclick={(e) => {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }}
  onkeydown={(e) => {
    if (open && e.key === "Escape") {
      open = false;
      arrow?.focus();
    }
  }}
/>

<span class="wrap" bind:this={root} role="group" aria-label="Synchronize">
  <ActionSquare
    {label}
    {inactive}
    {busy}
    reason={unavailable && !busy ? reason : null}
    onclick={onrun}
  >
    {#snippet icon()}
      {#if action === "fetchAll"}
        <RefreshCw size={24} strokeWidth={1.8} />
      {:else if action === "pullFfOnly"}
        <ArrowDownToLine size={24} strokeWidth={1.8} />
      {:else}
        <GitPullRequestArrow size={24} strokeWidth={1.8} />
      {/if}
    {/snippet}
    {#snippet badge()}
      <button
        type="button"
        class="arrow"
        bind:this={arrow}
        aria-label="Choose the default action"
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={() => (open = !open)}
      >
        <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
      </button>
    {/snippet}
  </ActionSquare>

  {#if notice}
    <span class="notice" role="alert">
      <TriangleAlert size={16} strokeWidth={1.8} aria-hidden="true" />
      <ErrorDetails text={notice} floating />
    </span>
  {/if}

  {#if open}
    <div class="menu" role="menu" tabindex="-1" onkeydown={onmenukeydown}>
      <p class="hint">Default action for this button</p>
      {#each entries as entry (entry.action)}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={entry.action === action}
          onclick={() => choose(entry.action)}
        >
          <span class="check" aria-hidden="true">{entry.action === action ? "✓" : ""}</span>
          {entry.label}
        </button>
      {/each}
    </div>
  {/if}
</span>

<style>
  .wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  /* Chevron : cible à part, dans le coin bas droit du carré. */
  .arrow {
    position: absolute;
    right: 2px;
    bottom: 2px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .arrow:hover {
    background: var(--selection);
  }

  .arrow:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  /* Message du dernier refus (avant S-80) : une ligne sous le carré, à l'écart du groupe centré. */
  .notice {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 20;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--warning);
    font-size: 13px;
    white-space: nowrap;
  }

  .menu {
    position: absolute;
    z-index: 25;
    top: calc(100% + 4px);
    left: 0;
    min-width: 240px;
    padding: 4px 0;
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    font-size: 13px;
  }

  .menu button {
    display: block;
    width: 100%;
    padding: 6px 12px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .menu button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .menu button:hover {
    background: var(--selection);
  }

  .hint {
    margin: 0;
    padding: 4px 12px;
    color: var(--muted);
    font-size: 12px;
  }

  .check {
    display: inline-block;
    width: 1em;
  }
</style>
