<script lang="ts">
  import ArrowUpFromLine from "@lucide/svelte/icons/arrow-up-from-line";
  import X from "@lucide/svelte/icons/x";
  import type { MismatchView, PushCheckView } from "../bindings";
  import ActionSquare from "./ActionSquare.svelte";

  /**
   * Push de la branche courante, bouton de 32 px de haut de la `Toolbar`, sans compteur (l'avance est en ligne 1) : désactivé
   * sans commit en avance, sa raison (« Nothing to push. », identité…) en infobulle ; actif pour une branche
   * « Not published » (un clic la publie sur `origin` ; sans `origin`, le refus « No origin remote. » du crate `git`
   * s'affiche en message ; sans `origin` mais avec un autre remote, le clic ouvre la liste des remotes, `remotes`,
   * S-55). Bloqué par un écart d'identité ou « No profile » (le garde Rust refuse aussi, voir `ensure_conform`) ou
   * par un commit à pousser fautif : la raison complète est l'infobulle, sans liste de commits (le garde Rust
   * refuse aussi, voir `ensure_pushable`) ; la correction passe par le menu de `ProfileBadge`. « Force push » (dialogue, `--force-with-lease`) seulement après une réécriture locale de
   * commits déjà poussés (S-24) ; un distant avancé sans réécriture reste un refus, jamais un force.
   */
  let {
    ahead,
    published,
    busy = false,
    blocked = null,
    noProfile = false,
    check = null,
    rewrite = false,
    onrun,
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
    /** Des commits déjà poussés ont été réécrits en local : le clic ouvre `ForcePushDialog` (même libellé et même couleur). */
    rewrite?: boolean;
    /** Clic après une réécriture : ouvre `ForcePushDialog`, ne pousse rien. */
    onforce?: () => void;
    /** Commits à pousser et leur classement (`get_push_check`) ; `reason` vide : aucun n'est fautif. */
    check?: Pick<PushCheckView, "reason" | "commits"> | null;
    /** L'identité du `.git/config` local diffère du profil : bouton bloqué, même raison que Commit. */
    blocked?: Pick<MismatchView, "profileName" | "rows"> | null;
    /** Le dépôt n'a pas de profil rattaché : bouton bloqué avec la raison « No profile ». */
    noProfile?: boolean;
    /** Commits de la branche courante absents de sa branche suivie (affichés en ligne 1, plus sur le bouton). */
    ahead: number;
    /** La branche courante suit une branche distante ; sinon « Not published ». */
    published: boolean;
    /** Un push est en cours : indicateur d'attente à la place de l'icône, non relançable. */
    busy?: boolean;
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
          ? "No profile"
          : check?.reason
            ? check.reason
            : published && ahead === 0
              ? "Nothing to push."
              : null,
  );
  /** Des commits à pousser sont fautifs (identité du dépôt conforme, profil rattaché). */
  const faulty = $derived(!blocked && !noProfile && !!check?.reason);
  /**
   * « Force push » : des commits déjà poussés ont été réécrits en local. L'identité (écart, « No profile », commit
   * fautif) garde la priorité : l'état bloqué reste celui de S-21 et S-22.
   */
  const force = $derived(rewrite && !blocked && !noProfile && !faulty && !operationBlocked);
  const inactive = $derived(busy || (!force && reason !== null));
  /** Bloqué par l'identité (écart, « No profile », commit fautif) : point `danger` sur le coin haut droit du bouton. */
  const identityBlocked = $derived(!!blocked || noProfile || faulty);

  function run() {
    if (inactive) return;
    if (force) onforce?.();
    else onrun();
  }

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

<span
  class="wrap"
  data-push-checked={check !== null ? "" : undefined}
  data-rewrite={force ? "" : undefined}
>
  <ActionSquare
    label="Push"
    {inactive}
    {busy}
    danger={identityBlocked}
    reason={reason && !busy && !force ? reason : null}
    onclick={run}
  >
    {#snippet icon()}
      <ArrowUpFromLine size={16} strokeWidth={1.8} />
    {/snippet}
  </ActionSquare>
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
</span>

<style>
  /* La largeur du groupe est celle du bouton ; la liste des remotes, plus large, s'ouvre en dessous. */
  .wrap {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    font-size: 13px;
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
</style>
