<script lang="ts">
  import Copy from "@lucide/svelte/icons/copy";
  import Download from "@lucide/svelte/icons/download";
  import Folder from "@lucide/svelte/icons/folder";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import User from "@lucide/svelte/icons/user";
  import type { RecentView } from "../bindings";
  import FilePath from "../components/FilePath.svelte";
  import ProfileBadge from "../components/ProfileBadge.svelte";
  import RepoPicker from "../components/RepoPicker.svelte";
  import { currentOs, shortcutLabel } from "../modifier";
  import { formatRelative } from "../relativeTime";

  let {
    recent,
    error,
    onopen,
    onchoose,
    onclone,
    onprofiles,
    noProfile = false,
    gitState = null,
    installOutput = null,
    installAddress = null,
    oncopycommand,
    oninstall,
    oncheck,
    notFound = null,
    onlocate,
    onremove,
    profiles = [],
    onswitchprofile,
    emptyProfile = null,
  }: {
    /**
     * Profil choisi dans `RepoPicker` sans dépôt ouvrable : `id` `null` pour « No profile » (Open folder… seul, aucun
     * clone sans profil). Remplace la liste Recent.
     */
    emptyProfile?: { id: string | null; name: string } | null;
    /** Profils dans l'ordre de `ProfileSettings`, pour le sélecteur de `RepoPicker`. */
    profiles?: { id: string; name: string }[];
    /** Choix d'un profil dans `RepoPicker` : ouvre son dernier dépôt présent (`null` : « No profile »). */
    onswitchprofile?: (profileId: string | null) => void;
    /** Chemin du dépôt introuvable (dernier dépôt ou récent cliqué) : « Repository not found: <chemin> ». */
    notFound?: string | null;
    /** « Locate… » : choisir le dossier où le dépôt a été déplacé. */
    onlocate?: () => void;
    /** « Remove from recent » : retire l'entrée de Recent (aucun fichier n'est supprimé). */
    onremove?: (path: string) => void;
    /**
     * Git absent : « Git not found » (`missing`), après « Install Command Line Tools » l'attente (`waiting`), ou
     * l'installation refusée par le système (`refused` : `installOutput`, la commande et Copy ; la revérification
     * automatique et « Check again » restent actifs).
     */
    gitState?: "missing" | "waiting" | "refused" | null;
    /** Message brut renvoyé par le système quand l'installation est refusée (`gitState` `refused`). */
    installOutput?: string | null;
    /** Adresse de la page de Git ouverte par le bouton (Windows, Linux), affichée quand l'ouverture est refusée. */
    installAddress?: string | null;
    /**
     * « Copy » : place `xcode-select --install` (macOS) ou l'adresse de la page de Git (Windows, Linux) dans le
     * presse-papiers (texte fixe côté Rust).
     */
    oncopycommand?: () => void;
    /**
     * Bouton d'installation du système : « Install Command Line Tools » (installation d'Apple), « Download Git for
     * Windows » ou « Open Git for Linux instructions » (page de Git dans le navigateur) ; rappelable.
     */
    oninstall?: () => void;
    /** « Check again » et revérification automatique (toutes les 2 s tant que Git est absent). */
    oncheck?: () => void;
    /** Aucun profil enregistré : « Create a first profile » ouvre `ProfileSettings` sur son formulaire de création. */
    noProfile?: boolean;
    /** « Clone… » (⌘⇧C) : ouvre `CloneDialog` ; `profileId` est celui de l'état « profil sans dépôt », sinon absent. */
    onclone?: (profileId?: string) => void;
    /** « Profiles » (⌘,) : ouvre `ProfileSettings`. */
    onprofiles?: () => void;
    recent: RecentView[];
    /** Message du dernier dossier refusé, ou `null`. */
    error: string | null;
    onopen: (path: string) => void;
    onchoose: () => void;
  } = $props();

  const mac = currentOs() === "macos";
  /** Bouton d'installation propre au système : Apple (macOS), page de Git pour Windows ou pour Linux. */
  const installLabel = mac
    ? "Install Command Line Tools"
    : currentOs() === "windows"
      ? "Download Git for Windows"
      : "Open Git for Linux instructions";

  /** Marge sous les 5 s de la reprise (CA-23). */
  const RECHECK_MS = 2000;

  $effect(() => {
    if (gitState === null) return;
    const timer = setInterval(() => oncheck?.(), RECHECK_MS);
    return () => clearInterval(timer);
  });
</script>

<main class="welcome">
  {#if gitState !== null}
    <h1>Git not found</h1>
    <p class="muted">
      Git is required. It is not installed on {mac ? "this Mac" : "this system"}.
    </p>
    {#if gitState === "waiting"}
      <p class="muted" role="status">
        Waiting for the {mac ? "Command Line Tools" : "Git"} installation…
      </p>
      <button type="button" class="open-folder" onclick={() => oncheck?.()}>
        <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" /> Check again
      </button>
    {:else if gitState === "refused"}
      <!-- Installation impossible : le message brut du système, puis la commande (macOS) ou l'adresse à copier. -->
      <p class="error" role="alert">
        <span>
          {mac ? "The installation could not be started:" : "The page could not be opened:"}
        </span>
        <span class="raw">{installOutput}</span>
      </p>
      <p class="muted">
        {mac ? "Run this command in Terminal instead:" : "Open this address in a browser instead:"}
      </p>
      <div class="command">
        <code>{mac ? "xcode-select --install" : installAddress}</code>
        <button type="button" class="open-folder" onclick={() => oncopycommand?.()}>
          <Copy size={16} strokeWidth={1.8} aria-hidden="true" /> Copy
        </button>
      </div>
      <button type="button" class="open-folder" onclick={() => oncheck?.()}>
        <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" /> Check again
      </button>
    {/if}
    <button type="button" class="open-folder" onclick={() => oninstall?.()}>
      <Download size={16} strokeWidth={1.8} aria-hidden="true" />
      {installLabel}
    </button>
  {:else}
    <h1>Welcome to Octogit</h1>

    {#if notFound}
      <p class="error" role="alert">Repository not found: {notFound}</p>
      <div class="actions">
        <button type="button" class="open-folder" onclick={() => onlocate?.()}>
          <Folder size={16} strokeWidth={1.8} aria-hidden="true" /> Locate…
        </button>
        <button type="button" class="open-folder" onclick={() => onremove?.(notFound)}>
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" /> Remove from recent
        </button>
      </div>
    {/if}

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}

    {#if emptyProfile !== null}
      <section class="empty">
        {#if recent.length > 0}
          <RepoPicker
            {recent}
            current={null}
            {profiles}
            {onopen}
            {onchoose}
            onclone={() => onclone?.()}
            {onswitchprofile}
          />
        {/if}
        {#if emptyProfile.id === null}
          <h2>No repositories without a profile.</h2>
        {:else}
          <h2>No repositories for {emptyProfile.name}</h2>
          <p class="muted">Open a folder or clone one with this profile.</p>
        {/if}
      </section>
    {:else if recent.length > 0}
      <section>
        <h2>Recent</h2>
        <!-- Sans dépôt ouvert : le sélecteur de profil s'ouvre sur « All profiles ». -->
        <RepoPicker
          {recent}
          current={null}
          {profiles}
          {onopen}
          {onchoose}
          {onclone}
          {onswitchprofile}
        />
        <ul class="recent">
          {#each recent as repo (repo.path)}
            <li>
              <button type="button" onclick={() => onopen(repo.path)}>
                <span class="identity">
                  <strong>{repo.name}</strong>
                  <span class="place"><FilePath path={repo.path} muted /></span>
                </span>
              </button>
              <ProfileBadge profile={repo.profile ?? null} />
              <span class="date">
                {repo.lastOpened === null ? "" : formatRelative(repo.lastOpened)}
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if noProfile}
      <p class="muted">
        No profile yet. A profile is a Git identity and an SSH key; repositories are attached to it
        by rules.
      </p>
      <button type="button" class="open-folder" onclick={() => onprofiles?.()}>
        <User size={16} strokeWidth={1.8} aria-hidden="true" /> Create a first profile
      </button>
    {/if}

    <button type="button" class="open-folder" onclick={onchoose}>
      <Folder size={16} strokeWidth={1.8} aria-hidden="true" /> Open folder…
      <kbd>{shortcutLabel("O")}</kbd>
    </button>
    {#if emptyProfile?.id !== null}
      <button
        type="button"
        class="open-folder"
        onclick={() => (emptyProfile ? onclone?.(emptyProfile.id!) : onclone?.())}
      >
        <Copy size={16} strokeWidth={1.8} aria-hidden="true" /> Clone…
        <kbd>{shortcutLabel("C", true)}</kbd>
      </button>
    {/if}
    <button type="button" class="open-folder" onclick={() => onprofiles?.()}>
      <User size={16} strokeWidth={1.8} aria-hidden="true" /> Profiles
      <kbd>{shortcutLabel(",")}</kbd>
    </button>
  {/if}
</main>

<style>
  .welcome {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    min-height: calc(100vh - var(--banner-h, 0px));
    padding: 48px 16px;
    box-sizing: border-box;
    background: var(--surface);
    color: var(--ink);
  }

  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 600;
  }

  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--muted);
  }

  section {
    width: min(640px, 100%);
  }

  .muted {
    margin: 0;
    color: var(--muted);
  }

  .error {
    margin: 0;
    padding: 8px 12px;
    border: 1px solid var(--danger);
    border-radius: 6px;
    color: var(--danger);
  }

  .error .raw {
    display: block;
    margin-top: 4px;
    font-family: var(--font-mono);
    white-space: pre-wrap;
  }

  .command {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .command code {
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface-raised);
    font-family: var(--font-mono);
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .recent {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--border);
    border-radius: 6px;
  }

  li + li {
    border-top: 1px solid var(--border);
  }

  .recent li {
    position: relative;
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 8px 12px;
  }

  .recent li:hover {
    background: var(--selection);
  }

  /* Le bouton couvre toute la ligne (badge et date compris) : un clic n'importe où ouvre le dépôt. */
  .recent button {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .recent button::after {
    content: "";
    position: absolute;
    inset: 0;
  }

  .recent button:focus-visible {
    outline: none;
  }

  .recent button:focus-visible::after {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .identity {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  /* Au-dessus de la zone cliquable du bouton : le survol du chemin ouvre son infobulle, un clic ouvre toujours le dépôt. */
  .place {
    position: relative;
    z-index: 1;
  }

  .date {
    flex-shrink: 0;
    color: var(--muted);
    font-size: 12px;
  }

  .open-folder {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 16px;
    border: 0;
    border-radius: 6px;
    background: var(--brand);
    box-shadow: var(--halo-brand);
    color: var(--on-brand);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  /* Au focus clavier, la lueur de focus s'ajoute à celle du bouton au lieu de la remplacer. */
  .open-folder:focus-visible {
    box-shadow: var(--halo-brand), var(--halo-focus);
  }

  kbd {
    margin-left: 8px;
    font-family: inherit;
    font-weight: 400;
  }
</style>
