<script lang="ts">
  import Copy from "@lucide/svelte/icons/copy";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import KeyRound from "@lucide/svelte/icons/key-round";
  import LockOpen from "@lucide/svelte/icons/lock-open";
  import PlugZap from "@lucide/svelte/icons/plug-zap";
  import Plus from "@lucide/svelte/icons/plus";
  import Save from "@lucide/svelte/icons/save";
  import X from "@lucide/svelte/icons/x";
  import type { ConnectionTestView, ProfileView, SshKeyView } from "../bindings";
  import { untrack } from "svelte";
  import { isKeyFileExists, splitGitError } from "../gitError";
  import { requiredReason } from "../missingFields";
  import { tildify, type SshApi } from "../sshKeys";
  import { emit } from "../toasts.svelte";
  import ReasonTip from "./ReasonTip.svelte";

  let {
    profile = $bindable(),
    mode,
    canSubmit,
    onsubmit,
    ssh,
  }: {
    profile: ProfileView;
    /** `create` : Name, `user.name`, `user.email`, SSH key ; `edit` ajoute la signature (la couleur est dans l'en-tête de l'écran). */
    mode: "create" | "edit";
    canSubmit: boolean;
    onsubmit: () => void;
    ssh: SshApi;
  } = $props();

  /** Clé du profil lue par le cœur (empreinte, `.pub`) ; `null` tant qu'elle n'est pas lue ou illisible. */
  let key: SshKeyView | null = $state(null);
  let keyError: string | null = $state(null);
  let generating = $state(false);
  let proposed = $state("");
  let proposedFor = $state("");
  let generatePassphrase = $state("");
  let generateError: string | null = $state(null);
  let unlockPassphrase = $state("");
  let unlockError: string | null = $state(null);
  let copied = $state(false);
  /** Test de connexion : en cours, ou résultat (texte à afficher tel quel) ; `null` avant tout test. */
  let testing = $state(false);
  let testResult: ConnectionTestView | null = $state(null);
  /** Début du message d'un refus : le reste est la sortie brute de SSH, montrée en mono. */
  const refusalPrefix = "Test failed: ";

  // Relit la clé à chaque changement de chemin (choix, génération, autre profil sélectionné).
  $effect(() => {
    const path = profile.sshKeyPath;
    copied = false;
    testResult = null;
    testing = false;
    unlockPassphrase = "";
    unlockError = null;
    if (path.trim() === "") {
      key = null;
      keyError = null;
      return;
    }
    let stale = false;
    ssh.inspect(path).then(
      (view) => {
        if (stale) return;
        key = view;
        keyError = null;
      },
      (failure) => {
        if (stale) return;
        key = null;
        keyError = String(failure);
      },
    );
    return () => {
      stale = true;
    };
  });

  async function choose() {
    const path = await ssh.choose();
    if (path !== null) {
      generating = false;
      profile.sshKeyPath = path;
    }
  }

  // Le panneau se ferme au changement de profil.
  $effect(() => {
    void profile.id;
    untrack(() => (generating = false));
  });

  // Tant que le panneau est ouvert, le fichier proposé suit le Name ; `proposedFor` est le nom
  // dont il est issu : Generate écrit toujours le fichier affiché.
  $effect(() => {
    if (!generating) return;
    const name = profile.name;
    let stale = false;
    ssh.propose(name).then((path) => {
      if (stale) return;
      proposed = path;
      proposedFor = name;
    });
    return () => {
      stale = true;
    };
  });

  function openGenerate() {
    generateError = null;
    generatePassphrase = "";
    proposed = "";
    proposedFor = profile.name;
    generating = true;
  }

  async function generate() {
    if (proposed === "") return;
    const profileId = profile.id;
    try {
      const view = await ssh.generate(proposedFor, generatePassphrase);
      // Autre profil sélectionné pendant l'appel : la clé existe, mais n'est rattachée à aucun brouillon.
      if (profile.id !== profileId) return;
      generatePassphrase = "";
      generateError = null;
      generating = false;
      key = view;
      profile.sshKeyPath = view.path;
    } catch (failure) {
      const text = String(failure);
      if (isKeyFileExists(text)) {
        // Fichier existant : le message reste sous son champ, jamais un `Toast`.
        generateError = text;
      } else {
        generateError = null;
        const { message, details } = splitGitError(text);
        emit({ variant: "error", text: message, details });
      }
    }
  }

  async function unlock() {
    if (!key) return;
    try {
      key = await ssh.unlock(key.path, unlockPassphrase);
      unlockPassphrase = "";
      unlockError = null;
    } catch (failure) {
      unlockError = String(failure);
    }
  }

  async function testConnection() {
    if (!key || testing) return;
    const path = key.path;
    testing = true;
    testResult = null;
    let result: ConnectionTestView;
    try {
      result = await ssh.testConnection(path);
    } catch (failure) {
      result = { status: "failed", message: `Test failed: ${String(failure)}` };
    }
    // Autre clé choisie pendant le test : son résultat n'est pas celui de la clé affichée.
    if (!key || key.path !== path) return;
    testing = false;
    testResult = result;
  }

  async function copyPublicKey() {
    if (!key) return;
    try {
      await ssh.copyPublicKey(key.path);
      copied = true;
    } catch (failure) {
      const { message, details } = splitGitError(String(failure));
      emit({ variant: "error", text: message, details });
    }
  }

  const submitReason = $derived(canSubmit ? null : requiredReason(profile));
</script>

<form
  class="profile-form"
  onsubmit={(event) => {
    event.preventDefault();
    if (canSubmit) onsubmit();
  }}
>
  <div class="field">
    <label for="profile-name">Name</label>
    <input id="profile-name" type="text" placeholder="e.g. Pro" bind:value={profile.name} />
  </div>

  <div class="field">
    <label for="profile-user-name">user.name</label>
    <input
      id="profile-user-name"
      type="text"
      placeholder="First Last"
      bind:value={profile.userName}
    />
  </div>
  <div class="field">
    <label for="profile-user-email">user.email</label>
    <input
      id="profile-user-email"
      type="text"
      placeholder="name@company.com"
      bind:value={profile.userEmail}
    />
  </div>

  {#if mode === "edit"}
    <label class="check">
      <input type="checkbox" bind:checked={profile.signCommits} />
      Sign commits with the profile SSH key
    </label>
  {/if}

  <div class="field">
    <label for="profile-ssh-key">SSH key</label>
    <div class="key-row">
      <output id="profile-ssh-key" class="mono grow" class:empty={profile.sshKeyPath === ""}>
        {profile.sshKeyPath === "" ? "No key yet" : tildify(profile.sshKeyPath)}
      </output>
      <button type="button" onclick={choose}>
        <FolderOpen size={16} strokeWidth={1.8} aria-hidden="true" />Choose…
      </button>
      <button type="button" onclick={openGenerate}>
        <KeyRound size={16} strokeWidth={1.8} aria-hidden="true" />Generate ed25519…
      </button>
    </div>
    {#if key?.fingerprint}
      <span class="mono small" data-testid="ssh-fingerprint">{key.fingerprint}</span>
    {/if}
    {#if keyError}
      <span class="problem" role="status">{keyError}</span>
    {/if}
  </div>

  {#if generating && proposed !== ""}
    <div class="panel" role="group" aria-label="Generate an ed25519 key">
      <span class="small">New key file</span>
      <span class="mono" data-testid="ssh-proposed">{tildify(proposed)}</span>
      <label for="ssh-generate-passphrase">Passphrase (optional)</label>
      <input
        id="ssh-generate-passphrase"
        type="password"
        autocomplete="off"
        bind:value={generatePassphrase}
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void generate();
          }
        }}
      />
      {#if generateError}
        <span class="problem" role="alert">{generateError}</span>
      {/if}
      <div class="row">
        <button type="button" class="primary" onclick={generate}>
          <KeyRound size={16} strokeWidth={1.8} aria-hidden="true" />Generate
        </button>
        <button type="button" onclick={() => (generating = false)}>
          <X size={16} strokeWidth={1.8} aria-hidden="true" />Cancel
        </button>
      </div>
    </div>
  {/if}

  {#if key?.needsPassphrase}
    <div class="panel" role="group" aria-label="Passphrase needed">
      <span class="small">
        This key is protected by a passphrase and has no .pub file. Enter the passphrase once:
        Octogit keeps it in the macOS keychain.
      </span>
      <label for="ssh-unlock-passphrase">Key passphrase</label>
      <input
        id="ssh-unlock-passphrase"
        type="password"
        autocomplete="off"
        bind:value={unlockPassphrase}
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void unlock();
          }
        }}
      />
      {#if unlockError}
        <span class="problem" role="alert">{unlockError}</span>
      {/if}
      <div class="row">
        <button type="button" class="primary" onclick={unlock}>
          <LockOpen size={16} strokeWidth={1.8} aria-hidden="true" />Unlock
        </button>
      </div>
    </div>
  {:else if key}
    <div class="row">
      <button type="button" onclick={copyPublicKey}>
        <Copy size={16} strokeWidth={1.8} aria-hidden="true" />Copy public key
      </button>
      <span class="small">to paste in GitHub › Settings › SSH keys</span>
      {#if copied}
        <span class="small" role="status">Copied</span>
      {/if}
      <span class="grow"></span>
      <!-- aria-disabled et non disabled : le focus clavier reste sur le bouton pendant le test. -->
      <button type="button" onclick={testConnection} aria-disabled={testing}>
        <PlugZap size={16} strokeWidth={1.8} aria-hidden="true" />
        {testResult && testResult.status !== "authenticated" ? "Test again" : "Test connection"}
      </button>
    </div>
    {#if testing}
      <span class="small" role="status">Testing the connection to github.com…</span>
    {:else if testResult?.status === "authenticated"}
      <span class="ok" role="status" data-testid="ssh-test-result">✓ {testResult.message}</span>
    {:else if testResult}
      <div class="warn" role="alert">
        <span data-testid="ssh-test-result">
          {#if refusalPrefix && testResult.message.startsWith(refusalPrefix)}{refusalPrefix}<span
              class="mono"
            >
              {testResult.message.slice(refusalPrefix.length)}
            </span>{:else}{testResult.message}{/if}
        </span>
        {#if testResult.status === "failed"}
          <br /><span class="small">Public key not added on GitHub yet?</span>
        {/if}
      </div>
    {/if}
  {/if}

  <div class="actions">
    <!-- aria-disabled et non disabled : le focus clavier reste sur le bouton, qui dit ce qui manque en infobulle. -->
    <ReasonTip reason={submitReason}>
      {#snippet children(tip)}
        <button type="submit" class="primary" aria-disabled={!canSubmit} {...tip}>
          {#if mode === "create"}
            <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
          {:else}
            <Save size={16} strokeWidth={1.8} aria-hidden="true" />
          {/if}
          {mode === "create" ? "Create profile" : "Save"}
        </button>
      {/snippet}
    </ReasonTip>
  </div>
</form>

<style>
  .profile-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  label {
    color: var(--muted);
    font-size: 11px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink);
    font-size: 13px;
  }

  .key-row,
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .grow {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .empty,
  .small {
    color: var(--muted);
  }

  .small {
    font-size: 12px;
  }

  .problem {
    color: var(--danger);
    font-size: 12px;
  }

  .ok,
  .warn {
    padding: 6px 8px;
    border-radius: 4px;
    font-size: 12px;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .ok {
    border: 1px solid var(--success);
    color: var(--success);
  }

  .warn {
    border: 1px solid var(--warning);
    color: var(--warning);
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface-raised);
  }

  .key-row button,
  .panel button:not(.primary),
  .row button:not(.primary) {
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  .row button[aria-disabled="true"] {
    color: var(--muted);
    cursor: default;
  }

  .panel .primary {
    padding: 4px 12px;
  }

  input[type="text"],
  input[type="password"] {
    padding: 6px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
  }

  input[type="text"]:focus-visible,
  input[type="password"]:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
  }

  .primary {
    padding: 6px 14px;
    border: 0;
    border-radius: 4px;
    background: var(--brand);
    color: var(--on-brand);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .primary[aria-disabled="true"] {
    background: var(--surface-raised);
    color: var(--muted);
    border: 1px solid var(--border);
    cursor: default;
  }
</style>
