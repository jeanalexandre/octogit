/**
 * Mode `pnpm dev:web` : à la place du runtime Tauri, les appels `invoke` passent par le pont local
 * (`/__bridge/<commande>`), qui exécute les vraies commandes du crate `app`.
 * Le dossier de données d'un test est donné par `?data_dir=<chemin>` dans l'adresse,
 * le dossier SSH par `?ssh_dir=<chemin>` (jamais le vrai `~/.ssh`).
 * L'intervalle du fetch automatique se règle par `?fetch_interval_ms=<ms>`.
 * `?test_path=<dossiers séparés par :>` remplace le `PATH` du pont (Git absent, faux `xcode-select`).
 * Le sélecteur de dossier natif n'existe pas dans le navigateur : `choose_folder` rend le dossier
 * posé par le test dans `window.__octogitChosenFolder` (`null` : sélecteur annulé) ; de même
 * `choose_ssh_key` rend le fichier posé dans `window.__octogitChosenFile`.
 * `export_palette` et `import_palette` écrivent et lisent ce même fichier ; le nom proposé à l'export est rangé dans
 * `window.__octogitProposedName`.
 * `copy_public_key` range la clé publique dans `window.__octogitClipboard` au lieu du presse-papiers, comme
 * `copy_install_command` (`xcode-select --install`) ;
 * `quit_app` (Quit de `DataVersionError`) incrémente `window.__octogitQuitCount` au lieu de fermer une fenêtre ;
 * `open_file_in_default_app` range le chemin complet demandé dans `window.__octogitOpened` (aucune application ne s'ouvre).
 * `?app_version=<version>` fixe la version rendue par `getVersion` (plugin `app` ; `0.0.0` par défaut, comme un build
 * local sans tag) ; il n'y a pas de menu natif dans le navigateur : `window.__octogitOpenAbout()` émet l'événement
 * `about-requested` que l'entrée « About Octogit » du menu émet dans l'application ; de même
 * `window.__octogitOpenReportBug()` émet `report-bug-requested` (« Report a Bug… »). `copy_bug_report_address` range
 * l'adresse vérifiée par le pont dans `window.__octogitClipboard`.
 * Bandeau de mise à jour : `?releases_url=<adresse>` remplace l'API des releases de GitHub (serveur d'exemple du test ;
 * jamais d'appel réel) et `?update_interval_ms=<ms>` raccourcit la cadence de 24 h de la minuterie de Rust. La
 * minuterie vit dans un processus du pont (`octogit-bridge watch_updates`) dont le flux SSE donne l'événement
 * `update-available`, ouvert à la première écoute de cet événement.
 */
import { setOsForTests } from "./lib/modifier";

const params = new URLSearchParams(window.location.search);
const dataDir = params.get("data_dir");
const sshDir = params.get("ssh_dir");

/** Intervalle du fetch automatique, injectable en test par `?fetch_interval_ms=<ms>` (défaut : 60 s). */
const fetchInterval = Number(params.get("fetch_interval_ms"));

/** Cadence des vérifications de version, injectable en test par `?update_interval_ms=<ms>` (défaut : 24 h). */
const updateInterval = Number(params.get("update_interval_ms"));

/**
 * Réglages du faux `ssh` du pont, par l'adresse : `?fake_ssh_mode=ok|denied|silent|offline` (`offline` : réseau
 * coupé, « Could not resolve hostname », code 255),
 * `?fake_ssh_account=<compte>` (mode ok), `?ssh_test_timeout_ms=<ms>` (délai du test de connexion, 10 s par défaut).
 */
const testHeaders = [
  ["fake_ssh_mode", "x-octogit-fake-ssh-mode"],
  ["fake_ssh_account", "x-octogit-fake-ssh-account"],
  ["ssh_test_timeout_ms", "x-octogit-ssh-test-timeout-ms"],
  // Mode `serve` (clone) : dépôts `--bare` servis, clé acceptée, retard de la réponse en secondes (clone lent).
  ["fake_ssh_serve_root", "x-octogit-fake-ssh-serve-root"],
  ["fake_ssh_allowed_key", "x-octogit-fake-ssh-allowed-key"],
  ["fake_ssh_delay", "x-octogit-fake-ssh-delay"],
  // `PATH` du pont (liste de dossiers) : simule Git absent et fournit un faux `xcode-select`.
  ["test_path", "x-octogit-test-path"],
  // Système simulé côté pont (`?test_os=windows|linux`, voir aussi `setOsForTests` ci-dessous) ; faux ouvreur de la
  // page de Git : `?fake_open_log=<fichier>` journalise l'adresse, `?fake_open_fail=<message>` simule un refus.
  ["test_os", "x-octogit-test-os"],
  ["fake_open_log", "x-octogit-fake-open-log"],
  ["fake_open_fail", "x-octogit-fake-open-fail"],
  // Bandeau de mise à jour : adresse de l'API des releases (serveur d'exemple) et version installée simulée.
  ["releases_url", "x-octogit-releases-url"],
  ["app_version", "x-octogit-app-version"],
] as const;

// `?test_os=windows|linux` : l'interface choisit ses textes et ses raccourcis pour ce système (le pont, lui, le
// reçoit par l'en-tête `x-octogit-test-os`).
const testOs = params.get("test_os");
if (testOs === "windows" || testOs === "linux" || testOs === "macos") setOsForTests(testOs);

declare global {
  interface Window {
    __octogitFetchIntervalMs?: number;
    __octogitUpdateIntervalMs?: number;
    __octogitChosenFolder?: string | null;
    __octogitChosenFile?: string | null;
    __octogitProposedName?: string;
    __octogitClipboard?: string;
    __octogitOpened?: string[];
    __octogitOpenAbout?: () => void;
    __octogitOpenReportBug?: () => void;
    __octogitQuitCount?: number;
  }
}

window.__octogitOpenAbout = () => emit("about-requested", null);
window.__octogitOpenReportBug = () => emit("report-bug-requested", null);

if (fetchInterval > 0) window.__octogitFetchIntervalMs = fetchInterval;
if (updateInterval > 0) window.__octogitUpdateIntervalMs = updateInterval;

type Internals = {
  invoke: (command: string, args?: unknown) => Promise<unknown>;
  transformCallback: (callback: (event: unknown) => void) => number;
  unregisterCallback: (id: number) => void;
};

/**
 * Événements Tauri du mode test : le plugin `event` n'existe pas dans le navigateur. `listen` y est
 * gardé en mémoire ; les événements de l'arbre de travail viennent du pont (`/__bridge-events/…`,
 * flux SSE d'un processus `octogit-bridge watch_working_tree`), ouvert par `watch_working_tree`.
 */
let nextId = 1;
const callbacks = new Map<number, (event: unknown) => void>();
/** événement → (identifiant d'écoute → identifiant de rappel) */
const listeners = new Map<string, Map<number, number>>();
let watching: EventSource | null = null;
let watchingUpdates: EventSource | null = null;

/** Flux SSE de la minuterie des vérifications de version (un par page), ouvert à la première écoute. */
function watchUpdates() {
  if (watchingUpdates) return;
  const query = new URLSearchParams();
  for (const [param, name] of [
    ["releases_url", "releases_url"],
    ["app_version", "app_version"],
  ] as const) {
    const value = params.get(param);
    if (value) query.set(name, value);
  }
  if (window.__octogitUpdateIntervalMs)
    query.set("interval_ms", String(window.__octogitUpdateIntervalMs));
  watchingUpdates = new EventSource(`/__bridge-events/update-available?${query}`);
  watchingUpdates.onmessage = (message) =>
    emit("update-available", JSON.parse(message.data) as unknown);
}

function emit(event: string, payload: unknown) {
  for (const [id, callback] of listeners.get(event) ?? [])
    callbacks.get(callback)?.({ event, id, payload });
}

/** Surveille `path` : résolu quand le processus du pont a démarré sa surveillance (rien ne se perd après). */
function watchWorkingTree(path: unknown): Promise<null> {
  watching?.close();
  watching = null;
  if (path === "") return Promise.resolve(null);
  const source = new EventSource(
    `/__bridge-events/working-tree-changed?path=${encodeURIComponent(String(path))}`,
  );
  watching = source;
  source.onmessage = (message) => {
    const payload = JSON.parse(message.data) as Record<string, unknown>;
    // L'événement de l'arbre de travail porte `tree`, celui du dépôt à relire `repository` ; l'autre est le changement de
    // `.git/config`.
    if ("tree" in payload) emit("working-tree-changed", payload);
    else emit("repository" in payload ? "repository-changed" : "repo-config-changed", payload);
  };
  return new Promise((resolve, reject) => {
    source.addEventListener("ready", () => resolve(null), { once: true });
    source.onerror = () => reject("Watching failed.");
  });
}

(
  window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: unknown }
).__TAURI_EVENT_PLUGIN_INTERNALS__ = {
  unregisterListener(event: string, eventId: number) {
    listeners.get(event)?.delete(eventId);
  },
};

/**
 * Clone : le pont lance un processus par commande, la progression ne peut pas lui être poussée. Pendant le clone,
 * `get_clone_progress` relit la dernière progression écrite par le processus du clone et l'événement
 * `clone-progress` est émis à chaque changement, comme le ferait Tauri.
 */
async function cloneWithProgress(args: unknown): Promise<unknown> {
  let last = "";
  const timer = setInterval(() => {
    void call("get_clone_progress")
      .then((progress) => {
        const text = JSON.stringify(progress);
        if (progress === null || text === last) return;
        last = text;
        emit("clone-progress", progress);
      })
      .catch(() => undefined);
  }, 100);
  try {
    return await call("clone_repository", args);
  } finally {
    clearInterval(timer);
  }
}

async function call(command: string, args?: unknown): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (dataDir) headers["x-octogit-data-dir"] = dataDir;
  if (sshDir) headers["x-octogit-ssh-dir"] = sshDir;
  // Lus à chaque appel : un test change le mode du faux `ssh` en cours de route (`history.replaceState`), sans
  // recharger la page (CA-47 : réseau coupé, puis refus de clé).
  const current = new URLSearchParams(window.location.search);
  for (const [param, header] of testHeaders) {
    const value = current.get(param);
    if (value) headers[header] = value;
  }
  const response = await fetch(`/__bridge/${command}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args ?? {}),
  });
  const body: unknown = await response.json();
  if (!response.ok) throw body;
  return body;
}

(window as unknown as { __TAURI_INTERNALS__: Internals }).__TAURI_INTERNALS__ = {
  transformCallback(callback) {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  },
  unregisterCallback(id) {
    callbacks.delete(id);
  },
  async invoke(command, args) {
    if (command === "plugin:event|listen") {
      const { event, handler } = args as { event: string; handler: number };
      const id = nextId++;
      listeners.set(event, (listeners.get(event) ?? new Map()).set(id, handler));
      if (event === "update-available") watchUpdates();
      return id;
    }
    if (command === "plugin:event|unlisten") {
      const { event, eventId } = args as { event: string; eventId: number };
      listeners.get(event)?.delete(eventId);
      return null;
    }
    if (command === "plugin:app|version") return params.get("app_version") || "0.0.0";
    if (command === "watch_working_tree") return watchWorkingTree((args as { path: string }).path);
    if (command === "clone_repository") return cloneWithProgress(args);
    if (command === "choose_folder") return window.__octogitChosenFolder ?? null;
    if (command === "choose_ssh_key") return window.__octogitChosenFile ?? null;
    if (command === "export_palette") {
      const { name, text } = args as { name: string; text: string };
      window.__octogitProposedName = name;
      const path = window.__octogitChosenFile ?? null;
      return path === null ? null : call("write_palette_file", { path, text });
    }
    if (command === "import_palette") {
      const path = window.__octogitChosenFile ?? null;
      return path === null ? null : call("read_palette_file", { path });
    }
    if (command === "copy_public_key") {
      window.__octogitClipboard = (await call("read_public_key", args)) as string;
      return null;
    }
    if (command === "copy_install_command") {
      window.__octogitClipboard = (await call("read_install_command")) as string;
      return null;
    }
    if (command === "copy_bug_report_address") {
      await call("check_bug_report_address", args);
      window.__octogitClipboard = (args as { url: string }).url;
      return null;
    }
    if (command === "copy_git_install_address") {
      window.__octogitClipboard = (await call("read_git_install_address")) as string;
      return null;
    }
    // Pas de fenêtre à fermer dans Chromium : Quit est rangé, le test le vérifie.
    if (command === "quit_app") {
      window.__octogitQuitCount = (window.__octogitQuitCount ?? 0) + 1;
      return null;
    }
    // Pas de menu natif dans Chromium : no-op.
    if (command === "open_edit_menu") return null;
    if (command === "open_file_in_default_app") {
      // Chromium n'ouvre aucune application : le chemin complet validé est rangé, le test le vérifie.
      const full = (await call("openable_path", args)) as string;
      (window.__octogitOpened ??= []).push(full);
      return null;
    }
    return call(command, args);
  },
};
export {};
