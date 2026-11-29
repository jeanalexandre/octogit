<script lang="ts">
  import ArrowUpFromLine from "@lucide/svelte/icons/arrow-up-from-line";
  import GitCommitHorizontal from "@lucide/svelte/icons/git-commit-horizontal";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import X from "@lucide/svelte/icons/x";
  import type { MismatchView, PushCheckView } from "../bindings";
  import ActionSquare from "./ActionSquare.svelte";
  import ErrorDetails from "./ErrorDetails.svelte";

  /**
   * Push de la branche courante, carré de 56 px de la `Toolbar`, sans compteur (l'avance est en ligne 1) : désactivé
   * sans commit en avance, sa raison (« Nothing to push. », identité…) en infobulle ; actif pour une branche
   * « Not published » (un clic la publie sur `origin` ; sans `origin`, le refus « No origin remote. » du crate `git`
   * s'affiche en message ; sans `origin` mais avec un autre remote, le clic ouvre la liste des remotes, `remotes`,
   * S-55). Bloqué par un écart d'identité ou « No profile » (le garde Rust refuse aussi, voir `ensure_conform`) ou
   * par un commit à pousser fautif : raison et liste des commits (le garde Rust refuse aussi, voir
   * `ensure_pushable`). « Force push » (dialogue, `--force-with-lease`) seulement après une réécriture locale de
   * commits déjà poussés (S-24) ; un distant avancé sans réécriture reste un refus, jamais un force.
   */
  let {
    ahead,
    published,
    busy = false,
    notice = null,
    blocked = null,
    noProfile = false,
    check = null,
    fixing = false,
    rewrite = false,
    onrun,
    onfix,
    onforce,
    operationBlocked = false,
    remotes = null,
    onchooseremote,
    oncancelremote,
  }: {
    /**
     * Remotes à choisir pour publier une branche « Not published » dans un dépôt sans `origin` (liste ouverte par le
     * clic sur le bouton), ou `null` : aucune liste. Choisir en pousse un ; Échap ou Cancel ferme sans rien pousser.
     */
    remotes?: string[] | null;
    /** Un remote de la liste est choisi : la branche y est publiée. */
    onchooseremote?: (remote: string) => void;
    /** La liste est fermée (Échap ou Cancel) : rien n'est poussé. */
    oncancelremote?: () => void;
    /** Un merge, un rebase, un cherry-pick ou un revert est en cours : bouton désactivé, « Operation in progress. » d'abord. */
    operationBlocked?: boolean;
    /** Des commits déjà poussés ont été réécrits en local : le bouton devient « Force push ». */
    rewrite?: boolean;
    /** Clic sur « Force push » : ouvre `ForcePushDialog`, ne pousse rien. */
    onforce?: () => void;
    /** Une réécriture « Fix commit identity » est en cours : non relançable. */
    fixing?: boolean;
    /** Clic sur « Fix commit identity » (état bloqué par les commits fautifs seulement). */
    onfix?: () => void;
    /** Commits à pousser et leur classement (`get_push_check`) ; `reason` vide : aucun n'est fautif. */
    check?: Pick<PushCheckView, "reason" | "commits"> | null;
    /** L'identité du `.git/config` local diffère du profil : bouton bloqué, même raison que Commit. */
    blocked?: Pick<MismatchView, "profileName" | "rows"> | null;
    /** Le dépôt n'a pas de profil rattaché : bouton bloqué avec la raison « No profile. ». */
    noProfile?: boolean;
    /** Commits de la branche courante absents de sa branche suivie (affichés en ligne 1, plus sur le bouton). */
    ahead: number;
    /** La branche courante suit une branche distante ; sinon « Not published ». */
    published: boolean;
    /** Un push est en cours : progression dans le bouton, non relançable. */
    busy?: boolean;
    /** Message d'une ligne du dernier push refusé ou échoué, ou `null`. */
    notice?: string | null;
    /** Clic sur le bouton : lance le push. */
    onrun: () => void;
  } = $props();

  /** Raison lisible du bouton désactivé, ou `null` s'il est actif. L'identité passe avant le reste. */
  const reason = $derived(
    operationBlocked
      ? "Operation in progress."
      : blocked
        ? `Identity does not match profile ${blocked.profileName}.`
        : noProfile
          ? "No profile."
          : check?.reason
            ? check.reason
            : published && ahead === 0
              ? "Nothing to push."
              : null,
  );
  /** La liste des commits à pousser accompagne la raison des commits fautifs, et elle seule. */
  const faulty = $derived(!blocked && !noProfile && !!check?.reason);
  /**
   * « Force push » : des commits déjà poussés ont été réécrits en local. L'identité (écart, « No profile », commit
   * fautif) garde la priorité : l'état bloqué reste celui de S-21 et S-22.
   */
  const force = $derived(rewrite && !blocked && !noProfile && !faulty && !operationBlocked);
  const inactive = $derived(busy || fixing || (!force && reason !== null));
  const label = $derived(busy ? "Pushing…" : force ? "Force push" : "Push");

  function run() {
    if (inactive) return;
    if (force) onforce?.();
    else onrun();
  }

  function fix() {
    if (!fixing && !busy) onfix?.();
  }

  const marks = { author: "✕ author", committer: "✕ committer" } as const;

  let list: HTMLElement | undefined = $state();

  /** À l'ouverture de la liste, le focus va sur son premier remote (tout au clavier). */
  $effect(() => {
    if (remotes) list?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  });

  function onlistkeydown(event: KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...(list?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(at + step + items.length) % items.length]?.focus();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (remotes && e.key === "Escape") oncancelremote?.();
  }}
/>

<span class="wrap" data-push-checked={check !== null ? "" : undefined}>
  {#snippet noticeLine(below: boolean)}
    <span class="notice" class:below role="alert">
      <TriangleAlert size={16} strokeWidth={1.8} aria-hidden="true" />
      <ErrorDetails text={notice ?? ""} floating={!below} />
    </span>
  {/snippet}
  <ActionSquare
    {label}
    {inactive}
    {busy}
    reason={reason && !busy && !force ? reason : null}
    data-force={force ? "" : undefined}
    onclick={run}
  >
    {#snippet icon()}
      <ArrowUpFromLine size={24} strokeWidth={1.8} />
    {/snippet}
  </ActionSquare>
  {#if notice && !(faulty && !busy)}
    {@render noticeLine(false)}
  {/if}
  {#if remotes && !busy}
    <div
      class="remotes"
      role="menu"
      aria-label="Publish to a remote"
      tabindex="-1"
      bind:this={list}
      onkeydown={onlistkeydown}
    >
      <p class="hint">Publish this branch to…</p>
      {#each remotes as remote (remote)}
        <button type="button" role="menuitem" onclick={() => onchooseremote?.(remote)}>
          <ArrowUpFromLine size={16} strokeWidth={1.8} aria-hidden="true" />
          {remote}
        </button>
      {/each}
      <button type="button" onclick={() => oncancelremote?.()}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
        Cancel
      </button>
    </div>
  {/if}
  {#if faulty && check && !busy}
    <div class="faulty">
      <p id="push-reason" class="reason">{reason}</p>
      <ul class="commits" data-push-commits aria-label="Commits to push">
        {#each check.commits as commit (commit.id)}
          <li>
            <code>{commit.shortId}</code>
            <span class="summary">{commit.summary}</span>
            <span class="mark" class:fault={commit.fault !== null}
              >{commit.fault ? marks[commit.fault] : "✓"}</span
            >
          </li>
        {/each}
      </ul>
      <button type="button" class="primary" aria-disabled={fixing} aria-busy={fixing} onclick={fix}>
        {#if fixing}
          <span class="spin" aria-hidden="true"><RefreshCw size={16} strokeWidth={1.8} /></span>
          Fixing…
        {:else}
          <GitCommitHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
          Fix commit identity
        {/if}
      </button>
      {#if notice}
        {@render noticeLine(true)}
      {/if}
    </div>
  {/if}
</span>

<style>
  /*
   * La largeur du groupe est celle du carré : la liste des commits fautifs, plus large, déborde de part et d'autre,
   * sous les carrés, et reste dans le flux (elle repousse le graphe sans le recouvrir).
   */
  .wrap {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    width: 56px;
    font-size: 13px;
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
    white-space: nowrap;
  }

  /* Sous « Fix commit identity » : dans le panneau, sur sa propre ligne. */
  .notice.below {
    position: static;
    white-space: normal;
  }

  /* Commits fautifs : un panneau sous le carré, avec la raison, la liste et « Fix commit identity ». */
  .faulty {
    flex: none;
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-sizing: border-box;
    width: 360px;
    padding: 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface-raised);
    color: var(--ink);
  }

  .reason {
    margin: 0;
    color: var(--muted);
  }

  .commits {
    box-sizing: border-box;
    max-height: 240px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .commits li {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 2px 0;
  }

  .commits code {
    font-family: ui-monospace, "SF Mono", monospace;
    color: var(--muted);
  }

  .summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mark {
    color: var(--muted);
    white-space: nowrap;
  }

  .mark.fault {
    color: var(--danger);
    font-weight: 600;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    white-space: nowrap;
  }

  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  button[aria-disabled="true"] {
    border-color: var(--border);
    color: var(--muted);
    cursor: default;
  }

  button.primary {
    align-self: flex-start;
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-weight: 600;
  }

  button.primary[aria-disabled="true"] {
    border-color: var(--border);
    background: var(--surface-raised);
    color: var(--muted);
  }

  .remotes {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 25;
    display: flex;
    flex-direction: column;
    min-width: 240px;
    padding: 4px 0;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface-raised);
  }

  .remotes button {
    width: 100%;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  .remotes button:hover {
    background: var(--selection);
  }

  .hint {
    margin: 0;
    padding: 4px 12px;
    color: var(--muted);
    font-size: 12px;
  }

  .spin {
    display: inline-flex;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
</style>
