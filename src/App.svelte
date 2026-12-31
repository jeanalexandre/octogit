<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import {
    commands,
    events,
    type CloneError,
    type CloneProgress,
    type DeleteWorktreePlanView,
    type CommitView,
    type Column,
    type CustomPaletteView,
    type DiffLayout,
    type ChangeStatusView,
    type FileChangeView,
    type ConflictListView,
    type OperationStateView,
    type OperationStepView,
    type ForcePushView,
    type LaunchState,
    type MismatchView,
    type OpenError,
    type ProfileView,
    type PushCheckView,
    type PushedRangeView,
    type LostCommitView,
    type RebasePlanView,
    type RecentView,
    type SectionLayoutView,
    type RepositoryView,
    type ResetModeView,
    type Palettes,
    type SyncAction,
    type Theme,
    type DataVersionErrorView,
    type UpdateView,
    type WorkingTreeView,
  } from "./lib/bindings";
  import { widthsFromList, widthsToList, type ColumnWidths } from "./lib/columnWidths";
  import { readable, TOKENS, usable } from "./lib/palette";
  import { applyWindowTheme, effectiveTheme, systemIsDark, watchSystem } from "./lib/theme";
  import type { BranchInput, BranchNameVerdict, TagNameVerdict } from "./lib/branchInput";
  import { createFetchFailureGate, runFetchNow, scheduleFetch } from "./lib/fetchScheduler";
  import { overwriteWarning, sameRewrite, type ForcePushPhase } from "./lib/forcePush";
  import { sshApi } from "./lib/sshKeys";
  import { commandKey, currentOs } from "./lib/modifier";
  import { splitGitError } from "./lib/gitError";
  import { dismiss, emit, toastState } from "./lib/toasts.svelte";
  import { checkedOutText, listedWorktrees, occupantOf } from "./lib/worktrees";
  import ToastLayer from "./lib/components/ToastLayer.svelte";
  import { parentCount } from "./lib/graphParents";
  import CloneDialog from "./lib/components/CloneDialog.svelte";
  import DeleteWorktreeDialog from "./lib/components/DeleteWorktreeDialog.svelte";
  import DiscardDialog from "./lib/components/DiscardDialog.svelte";
  import { discardCounts, type DiscardCounts } from "./lib/discardCount";
  import ResetHardDialog from "./lib/components/ResetHardDialog.svelte";
  import DropStashDialog from "./lib/components/DropStashDialog.svelte";
  import IdentityMismatch from "./lib/components/IdentityMismatch.svelte";
  import RefContextMenu, {
    type DeleteConfirm,
    type RefMenuTarget,
    type RemoteDeleteConfirm,
    type TagDeleteConfirm,
  } from "./lib/components/RefContextMenu.svelte";
  import {
    activeSelection,
    resolveReceiving,
    runIntegrate,
    toggleSelection,
    type RefSelection,
  } from "./lib/integrate";
  import ConflictResolver from "./lib/screens/ConflictResolver.svelte";
  import InteractiveRebase from "./lib/screens/InteractiveRebase.svelte";
  import OperationBanner from "./lib/components/OperationBanner.svelte";
  import UpdateBanner from "./lib/components/UpdateBanner.svelte";
  import { isStashOperation, type OperationKind } from "./lib/operation";
  import type { RebaseEnd, TodoEntry } from "./lib/rebasePlan";
  import AbortMergeDialog from "./lib/components/AbortMergeDialog.svelte";
  import AboutDialog from "./lib/components/AboutDialog.svelte";
  import ReportBugDialog from "./lib/components/ReportBugDialog.svelte";
  import { emptyBugDraft } from "./lib/bugReport";
  import { getVersion } from "@tauri-apps/api/app";
  import DataVersionError from "./lib/components/DataVersionError.svelte";
  import ChangelogDialog from "./lib/components/ChangelogDialog.svelte";
  import DiffView from "./lib/screens/DiffView.svelte";
  import History from "./lib/screens/History.svelte";
  import PaletteSettings from "./lib/screens/PaletteSettings.svelte";
  import ProfileSettings from "./lib/screens/ProfileSettings.svelte";
  import Welcome from "./lib/screens/Welcome.svelte";

  // `raw` : le dépôt est toujours remplacé en entier, jamais muté ; un proxy profond sur 10 000 commits ralentit chaque lecture.
  let screen: LaunchState | null = $state.raw(null);
  let recent: RecentView[] = $state([]);
  let error: string | null = $state(null);
  let hiddenColumns: Column[] = $state([]);
  /** Largeurs réglées des colonnes refs, auteur, date et SHA, communes à tous les dépôts. */
  let columnWidths: ColumnWidths = $state({});
  let profiles: ProfileView[] = $state([]);
  /** `ProfileSettings` ouvert (Cmd+,) par-dessus l'écran d'origine, où Échap ramène. */
  let settingsOpen = $state(false);
  /** `PaletteSettings` ouvert par-dessus `History` qui reste monté dessous (inerte). */
  let paletteSettingsOpen = $state(false);
  /**
   * `DiffView` ouvert dans `History`, à la place du graphe qui reste monté dessous (sélection et défilement intacts) :
   * Échap le ferme et rend le même écran. `null` : fermé. `History` le ferme aussi quand une autre ligne est
   * sélectionnée (`onclosediff`) ; ici, il se ferme quand son fichier ou son commit disparaît.
   */
  let diff: {
    /** `commit` : un fichier d'un commit ; `work` : un fichier non indexé ; `staged` : un fichier indexé. */
    mode: "commit" | "work" | "staged";
    commit: string;
    parent: string | null;
    summary: string;
    /** Fichiers du commit, ou du groupe de `WorkingChanges` tel qu'il est maintenant. */
    files: FileChangeView[];
    /** Rang du fichier affiché. */
    index: number;
  } | null = $state.raw(null);

  /** Affichage du diff d'un commit (unifié ou côte à côte), commun à tous les dépôts. */
  let diffLayout: DiffLayout = $state("unified");

  async function chooseDiffLayout(layout: DiffLayout) {
    diffLayout = layout;
    await commands.setDiffLayout(layout);
  }

  /** Fichier dont un geste de `DiffView` (Stage, Unstage) attend la réponse de Git. */
  let moving: { mode: "work" | "staged"; file: string } | null = null;

  /**
   * L'arbre de travail a changé : le diff ouvert suit la liste de son groupe. Si son fichier l'a quittée par un geste
   * de `DiffView` (`byDiff`), le fichier qui prend sa place s'affiche, à défaut celui juste au-dessus ; sinon, ou si la
   * liste est vide, le diff se ferme. La surveillance peut publier l'arbre avant la réponse du geste : on attend celle-ci.
   */
  function followTree(tree: WorkingTreeView | null, byDiff = false) {
    if (diff === null || diff.mode === "commit" || tree === null) return;
    const live = diff.mode === "work" ? tree.unstaged : tree.staged;
    const { path } = diff.files[diff.index];
    const at = live.findIndex((f) => f.path === path);
    if (at >= 0) {
      diff = { ...diff, files: live, index: at };
    } else if (byDiff && live.length > 0) {
      diff = { ...diff, files: live, index: Math.min(diff.index, live.length - 1) };
    } else if (byDiff) {
      void closeDiff();
    } else if (moving?.mode !== diff.mode || moving.file !== path) {
      diff = null;
    }
  }

  /**
   * Opération en cours du dépôt (merge, rebase, cherry-pick, revert), lue de `.git` : lancée dans Octogit et arrêtée
   * sur un conflit, ou trouvée au terminal. Elle reste en cours jusqu'à Continue ou Abort, quel que soit l'écran.
   * `other` : branche fusionnée (merge), base (rebase), SHA abrégé du commit (cherry-pick, revert) ; `step` : étape
   * d'un rebase. `seen` : fichiers vus en conflit (Resolved se relit avec eux) ; `left` et `resolved` : comptes de la
   * dernière liste lue (`null` : pas encore lue). `null` : aucune opération.
   */
  let operation: {
    path: string;
    /** `pop` et `apply` : conflit d'un Pop ou d'un Apply, tenu ici seulement (Git ne laisse aucun marqueur). */
    kind: OperationKind;
    receiving: string;
    other: string;
    step: OperationStepView | null;
    oursLane: number;
    theirsLane: number;
    seen: string[];
    left: number | null;
    resolved: number;
  } | null = $state.raw(null);
  /** `ConflictResolver` ouvert par-dessus `History` qui reste monté dessous (inerte). */
  let resolverOpen = $state(false);
  /** Confirmation d'Abort ouverte (au moins un fichier résolu). */
  let abortAsk = $state(false);
  let operationBusy = $state(false);
  /** Start rebase en cours d'exécution, sans conflit : le bandeau n'a pas de Resolve. */
  let rebaseRunning = $state(false);
  /** Hauteur mesurée de `OperationBanner`. */
  let bannerHeight = $state(0);

  function reportList(list: ConflictListView, seen: string[]) {
    if (operation === null) return;
    operation = {
      ...operation,
      seen,
      left: list.files.filter((f) => f.group === "conflicted").length,
      resolved: list.files.filter((f) => f.group === "resolved").length,
    };
  }

  /** Back to graph ou Échap : `History` revient, l'opération reste en cours. */
  function backToGraph() {
    resolverOpen = false;
  }

  /** Resolve du bandeau : `ConflictResolver` revient, avec les résolutions déjà marquées. */
  function resolveAgain() {
    settingsOpen = false;
    importDraft = null;
    resolverOpen = true;
  }

  /**
   * Continue ou Abort : le dépôt relu remplace l'affichage, `ConflictResolver` et le bandeau disparaissent. Un
   * rebase qui s'arrête de nouveau sur un conflit reste en cours : l'étape avance et `ConflictResolver` reste
   * ouvert sur les nouveaux fichiers.
   */
  async function endOperation(
    run: (
      path: string,
    ) =>
      | ReturnType<typeof commands.continueOperation>
      | ReturnType<typeof commands.abortOperation>
      | ReturnType<typeof commands.finishStashConflict>,
    failure: string,
  ) {
    const op = operation;
    if (op === null || operationBusy || op.path !== openPath) return;
    operationBusy = true;
    try {
      const result = await run(op.path);
      applyCommitted(op.path, result);
      const again = result.status === "ok" && "conflict" in result.data && result.data.conflict;
      abortAsk = false;
      if (again) await syncOperation(op.path, true);
      else {
        operation = null;
        resolverOpen = false;
      }
    } catch (e) {
      abortAsk = false;
      const text = typeof e === "string" ? e : failure;
      const { message, details } = splitGitError(text);
      // Refus ou échec : `Toast` d'erreur, l'opération reste en cours. Continue ajoute l'état du dépôt.
      emit({
        variant: "error",
        text:
          failure === "Continue failed."
            ? "Continue failed. Repository left as is. Resolve, then Continue again."
            : message,
        details,
      });
    } finally {
      operationBusy = false;
    }
  }

  /** Continue d'un merge, d'un rebase, d'un cherry-pick ou d'un revert ; Done d'un Pop ou d'un Apply en conflit. */
  function continueOperation() {
    if (operation === null || operation.left !== 0) return;
    if (isStashOperation(operation.kind)) {
      // Aucun commit : ni identité ni profil n'entrent en jeu. Fichiers désindexés, stash gardé.
      void endOperation((p) => commands.finishStashConflict(p), "Done failed.");
    } else if (continueReason === null) {
      void endOperation((p) => commands.continueOperation(p), "Continue failed.");
    }
  }

  /** Abort de l'opération en cours ; celui d'un Pop ou d'un Apply remet les fichiers touchés, le stash reste. */
  function runAbort(): Promise<unknown> {
    const op = operation;
    if (op !== null && isStashOperation(op.kind)) {
      return endOperation((p) => commands.abortStashConflict(p, op.other), "Abort failed.");
    }
    return endOperation((p) => commands.abortOperation(p), "Abort failed.");
  }

  /** Abort : confirmé si un fichier est déjà résolu, sinon sans confirmation. */
  function abortOperation() {
    if (operation === null || operationBusy) return;
    if (operation.resolved > 0) abortAsk = true;
    else void runAbort();
  }

  /**
   * Un Pop ou un Apply qui rend des fichiers en conflit : le stash reste dans la liste, `ConflictResolver` s'ouvre
   * par-dessus `History` avec `OperationBanner` (Abort, Done). L'état est tenu en mémoire : Git ne laisse aucun
   * marqueur, un redémarrage le perd et les fichiers restent « Conflict » dans `WorkingChanges`.
   */
  function startStashConflict(path: string, stash: string, kind: "pop" | "apply") {
    if (screen?.screen !== "history" || openPath !== path) return;
    const repository = screen.repository;
    const branch = repository.refs.find((r) => r.kind === "branch" && r.current)?.name ?? "HEAD";
    const oursLane = laneOf(repository, branch);
    operation = {
      path,
      kind,
      receiving: branch,
      other: stash,
      step: null,
      oursLane,
      theirsLane: (oursLane + 1) % 6,
      seen: [],
      left: null,
      resolved: 0,
    };
    resolverOpen = true;
  }

  /**
   * Relit l'opération en cours de `path` dans `.git` (ouverture, retour dans la fenêtre, surveillance du dépôt) : une
   * opération lancée ou trouvée au terminal donne le bandeau sans ouvrir `ConflictResolver` (Resolve l'ouvre), une
   * opération terminée ou abandonnée au terminal le retire. `open` : ouvre `ConflictResolver` (opération lancée
   * dans Octogit). Une opération inchangée, étape comprise, n'est pas touchée.
   */
  async function syncOperation(path: string, open = false) {
    // Seule la dernière lecture compte : une réponse plus ancienne (lancée avant le conflit) ne défait pas la plus
    // récente. Son `open` n'est pas perdu : `resolverWanted` est honoré par la lecture qui s'applique.
    // Un Pop ou un Apply en conflit n'a aucun marqueur dans `.git` : la lecture ne le retire ni ne le remplace.
    if (operation !== null && operation.path === path && isStashOperation(operation.kind)) {
      resolverWanted = false;
      return;
    }
    const mine = ++syncSeq;
    if (open) resolverWanted = true;
    let found: OperationStateView | null;
    try {
      found = unwrap(await commands.readOperation(path));
    } catch {
      if (mine === syncSeq) resolverWanted = false;
      return;
    }
    if (mine !== syncSeq) return;
    // Un Pop ou un Apply passé en conflit pendant la lecture : elle date d'avant lui et ne le retire pas.
    if (operation !== null && operation.path === path && isStashOperation(operation.kind)) {
      resolverWanted = false;
      return;
    }
    if (openPath !== path || screen?.screen !== "history") {
      resolverWanted = false;
      return;
    }
    const current = operation !== null && operation.path === path ? operation : null;
    if (found === null) {
      resolverWanted = false;
      if (current !== null) {
        operation = null;
        resolverOpen = false;
        abortAsk = false;
      }
      return;
    }
    const unchanged =
      current !== null &&
      current.kind === found.kind &&
      current.receiving === found.receiving &&
      current.other === found.other &&
      current.step?.current === found.step?.current &&
      current.step?.total === found.step?.total;
    if (unchanged) {
      if (resolverWanted) resolverOpen = true;
      resolverWanted = false;
      return;
    }
    const rebase = found.kind === "rebase";
    // Ours est la base rejouée d'un rebase, la branche qui reçoit pour les autres.
    const receivingLane = laneOf(screen.repository, found.receiving);
    const otherLane = laneOf(screen.repository, found.other);
    const next = {
      path,
      kind: found.kind,
      receiving: found.receiving,
      other: found.other,
      step: found.step ?? null,
      oursLane: rebase ? otherLane : receivingLane,
      theirsLane: rebase ? receivingLane : otherLane,
      seen: [] as string[],
      left: null as number | null,
      resolved: 0,
    };
    operation = next;
    if (resolverWanted) resolverOpen = true;
    else void loadCounts(next);
    resolverWanted = false;
  }

  /** Lecture de l'opération la plus récemment lancée, et ouverture de `ConflictResolver` demandée par un lancement. */
  let syncSeq = 0;
  let resolverWanted = false;

  /** Comptes du bandeau d'une opération trouvée au terminal : la liste des fichiers lue sans ouvrir `ConflictResolver`. */
  async function loadCounts(op: NonNullable<typeof operation>) {
    try {
      const list = unwrap(await commands.listConflicts(op.path, op.other, op.seen));
      if (operation !== op) return;
      const conflicted = list.files.filter((f) => f.group === "conflicted").map((f) => f.path);
      reportList(list, [...new Set([...op.seen, ...conflicted])]);
    } catch {
      // Les comptes restent inconnus : le bandeau n'affiche pas de nombre de fichiers.
    }
  }

  /** Lane (0 à 5) de la branche `name` : celle du commit qu'elle désigne dans le graphe. */
  function laneOf(repository: RepositoryView, name: string): number {
    const target = repository.refs.find((r) => r.name === name && r.kind !== "tag")?.target;
    return (repository.commits.find((c) => c.id === target)?.lane ?? 0) % 6;
  }

  function unwrap<T>(result: { status: "ok"; data: T } | { status: "error"; error: string }): T {
    if (result.status !== "ok") throw result.error;
    return result.data;
  }

  // Un autre écran prend la place de `History` ou le couvre : le diff se ferme, on revient au graphe.
  $effect(() => {
    if (settingsOpen || covered || openPath === null) diff = null;
  });

  async function closeDiff() {
    const file = diff?.files[diff.index]?.path;
    const group = diff?.mode === "work" ? "unstaged" : diff?.mode === "staged" ? "staged" : null;
    diff = null;
    await tick();
    // Le focus revient au fichier d'où l'on était parti, même si un geste de `DiffView` l'a passé dans l'autre liste.
    const where = group === null ? "" : `[data-group="${group}"]`;
    const row = `[data-file="${CSS.escape(file ?? "")}"]`;
    (
      document.querySelector<HTMLElement>(where + row) ?? document.querySelector<HTMLElement>(row)
    )?.focus();
  }

  async function loadFileDiff(file: string) {
    const asked = diff;
    if (screen?.screen !== "history" || asked === null) throw "No file is open.";
    const path = screen.repository.path;
    const result =
      asked.mode === "commit"
        ? await commands.commitFileDiff(path, asked.commit, file)
        : await commands.workingFileDiff(path, file, asked.mode === "staged");
    if (result.status === "ok") return result.data;
    // Un autre fichier est ouvert depuis, ou plus aucun, ou le worktree a disparu : cet échec ne le concerne pas.
    if (asked.mode === "commit" && !(await goneAfterReread(path)) && diff === asked) {
      // Lecture du diff d'un commit en échec : `Toast` d'erreur, la vue se ferme et le graphe reste tel quel.
      emitGitError(result.error);
      diff = null;
    }
    throw result.error;
  }

  /**
   * Stage ou Unstage (selon le mode de `DiffView`) du fichier ou de lignes de son diff : l'état rendu par Git remplace
   * `WorkingChanges` et la ligne WIP sans attendre la surveillance. Rejette avec le message de Git si refusé.
   */
  async function applyChange(change: { file: string; lines: number[] | null }) {
    const path = openPath;
    const mode = diff?.mode;
    if (path === null || (mode !== "work" && mode !== "staged")) throw "No file is open.";
    const stage = mode === "work";
    moving = { mode, file: change.file };
    const result = await (
      change.lines === null
        ? commands.moveFile(path, change.file, stage)
        : commands.moveLines(path, change.file, change.lines, stage)
    ).finally(() => (moving = null));
    if (result.status !== "ok") {
      // Refusé : si le fichier a quitté sa liste entre-temps, ce n'est pas par ce geste.
      followTree(workingTree);
      throw result.error;
    }
    if (openPath !== path) return;
    // Un autre fichier ouvert pendant l'écriture : ce n'est pas lui que ce geste a sorti de sa liste.
    if (diff?.mode === mode && diff.files[diff.index].path === change.file)
      followTree(result.data, true);
    workingTree = result.data;
  }

  /** Confirmation de Discard this file d'un fichier de Unstaged ou de Staged, avec le dépôt concerné. */
  let discardDialog: {
    path: string;
    /** Variante « tout » (Discard all) : `file`, `group` et `status` sont alors sans objet. */
    all: boolean;
    file: string;
    group: "unstaged" | "staged";
    status: ChangeStatusView;
    /** Décompte de « Discard all », figé à l'ouverture : l'arbre peut changer sous le dialogue. */
    counts: DiscardCounts | null;
    busy: boolean;
  } | null = $state(null);

  /** Menu d'un fichier de `WorkingChanges` (Unstaged ou Staged) : « Discard this file ». */
  function openFileMenu(group: "unstaged" | "staged", file: FileChangeView, event: MouseEvent) {
    event.preventDefault();
    if (screen?.screen !== "history") return;
    let { clientX: x, clientY: y } = event;
    // Touche menu ou Maj+F10 : pas de pointeur, le menu s'ouvre sous le fichier.
    if (x === 0 && y === 0 && event.currentTarget instanceof HTMLElement) {
      const box = event.currentTarget.getBoundingClientRect();
      x = box.left;
      y = box.bottom;
    }
    refMenu = { name: file.path, kind: "file", group, status: file.status, x, y };
  }

  /** « Discard all » : ouvre le dialogue de décompte (jamais pendant une opération, jamais sur un arbre propre). */
  function askDiscardAll() {
    if (openPath === null || operationBlocked || !workingTree) return;
    const counts = discardCounts(workingTree);
    if (counts.staged + counts.unstaged + counts.untracked === 0) return;
    discardDialog = {
      path: openPath,
      all: true,
      file: "",
      group: "unstaged",
      status: "modified",
      counts,
      busy: false,
    };
  }

  async function discardFile() {
    const asked = discardDialog;
    if (asked === null || asked.busy || operationBlocked) return;
    discardDialog = { ...asked, busy: true };
    const result = asked.all
      ? await commands.discardAll(asked.path)
      : await commands.discardFile(asked.path, asked.file, asked.group === "staged");
    // Succès ou refus, le dialogue se ferme ; un refus de Git est un `Toast` d'erreur.
    discardDialog = null;
    if (result.status === "ok") {
      if (openPath === asked.path) workingTree = result.data;
    } else {
      emitGitError(result.error);
    }
  }
  /** Dernier fetch automatique réussi du dépôt ouvert (secondes depuis l'epoch). */
  let lastFetched: number | null = $state(null);
  /**
   * Le dernier fetch (automatique ou Fetch All) a échoué faute de réseau : `FetchStatus` dit « offline ». Le fetch
   * automatique réessaie chaque minute ; au premier succès l'état repasse à « fetched n min ago ». Le dernier âge réussi
   * est gardé, aucune branche locale ni l'arbre de travail ne change.
   */
  let fetchOffline = $state(false);
  /** Un seul `Toast` d'erreur de fetch automatique tant qu'aucun fetch n'a réussi (fermé ou non). */
  const fetchFailureGate = createFetchFailureGate();
  /** Le `Toast` de fetch automatique affiché (`null` : aucun) ; retrouvé pour être remplacé quand la cause change. */
  let fetchToastId: number | null = null;
  /** Incrémenté à chaque ouverture explicite : rouvrir le dépôt déjà ouvert relance son fetch d'ouverture. */
  let openCount = $state(0);
  const openPath = $derived.by(() => {
    const current = screen as LaunchState | null;
    return current?.screen === "history" ? current.repository.path : null;
  });

  // Fetch en fond à l'ouverture puis chaque minute ; changer de dépôt arrête la planification de l'ancien.
  $effect(() => {
    const path = openPath;
    void openCount;
    if (path === null) return;
    lastFetched = null;
    fetchOffline = false;
    fetchFailureGate.reset();
    fetchToastId = null;
    pushRemotes = null;
    return scheduleFetch({
      path,
      intervalMs: window.__octogitFetchIntervalMs,
      run: async () => {
        const result = await commands.fetchRepository(path);
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        if (result.status !== "ok") {
          // Le worktree a disparu pendant le fetch : c'est sa disparition qui est annoncée, pas l'échec.
          if (await goneAfterReread(path)) return;
          // Réseau coupé : « offline » seul, le dernier âge est gardé ; un autre échec (le réseau répond) garde
          // l'affichage normal. Dans les deux cas un seul `Toast` d'erreur tant qu'aucun fetch n'a réussi.
          fetchOffline = result.error.kind === "offline";
          const action = fetchFailureGate.failed(result.error);
          if (action === "emit") {
            // Un `Toast` déjà là au même texte (Fetch All manuel) fusionne : son id n'est pas à nous, on ne le retient pas.
            const before = new Set(toastState.items.map((t) => t.id));
            const id = emitSyncFailure(result.error);
            fetchToastId = before.has(id) ? null : id;
          } else if (action === "replace" && toastState.items.some((t) => t.id === fetchToastId)) {
            // La cause a changé : le `Toast` affiché (s'il ne l'a pas été fermé) cède la place à celui du nouvel échec.
            if (fetchToastId !== null) dismiss(fetchToastId);
            const before = new Set(toastState.items.map((t) => t.id));
            const id = emitSyncFailure(result.error);
            fetchToastId = before.has(id) ? null : id;
          }
          return;
        }
        fetchOffline = false;
        fetchFailureGate.succeeded();
        // `null` : les refs n'ont pas changé (cas courant), le graphe n'est pas redessiné.
        // Le fetch ne rattache rien : le profil reste celui de l'ouverture.
        if (result.data !== null) {
          if (!rewrittenLocally(screen.repository, result.data))
            fetchedCommits = result.data.commits;
          screen = {
            screen: "history",
            repository: {
              ...result.data,
              profile: screen.repository.profile,
              mismatch: screen.repository.mismatch,
            } satisfies RepositoryView,
          };
        }
        lastFetched = Date.now() / 1000;
      },
    });
  });

  /**
   * `ReportBugDialog` ouvert (icône « Report a bug » de la `Toolbar`, ou « Report a Bug… » du menu natif, événement
   * `ReportBugRequested`), sur tous les écrans. Les textes saisis restent en mémoire jusqu'à ce qu'Octogit quitte :
   * jamais passés à une commande, sauf dans l'adresse ouverte ou copiée.
   */
  let reportBugOpen = $state(false);
  let bugDraft = $state(emptyBugDraft());
  /** Message brut du système quand l'ouverture de la page a échoué ; `null` sinon. */
  let bugReportError: string | null = $state(null);
  /** Version installée et système, lus une fois à la première ouverture du dialogue. */
  let bugVersion = $state("");
  let bugSystem = $state("");
  let bugFactsAsked = false;

  function openReportBug() {
    reportBugOpen = true;
    if (bugFactsAsked) return;
    bugFactsAsked = true;
    void getVersion().then(
      (v) => (bugVersion = v),
      () => undefined,
    );
    void commands.getSystemDescription().then(
      (s) => (bugSystem = s),
      () => undefined,
    );
  }

  function closeReportBug() {
    reportBugOpen = false;
    bugReportError = null;
  }

  async function continueBugReport(address: string) {
    const result = await commands.openBugReport(address);
    if (result.status === "ok") {
      bugDraft = emptyBugDraft();
      closeReportBug();
    } else {
      bugReportError = result.error;
    }
  }

  async function copyBugReportAddress(address: string) {
    const result = await commands.copyBugReportAddress(address);
    if (result.status !== "ok") emit({ variant: "error", text: result.error });
  }

  $effect(() => {
    let stale = false;
    let unlisten: (() => void) | undefined;
    void events.reportBugRequested
      .listen(() => openReportBug())
      .then((off) => {
        if (stale) off();
        else unlisten = off;
      });
    return () => {
      stale = true;
      unlisten?.();
    };
  });

  /** `AboutDialog` ouvert (« About Octogit » du menu natif, événement `AboutRequested`), sur tous les écrans. */
  let aboutOpen = $state(false);
  $effect(() => {
    let stale = false;
    let unlisten: (() => void) | undefined;
    void events.aboutRequested
      .listen(() => {
        aboutOpen = true;
      })
      .then((off) => {
        if (stale) off();
        else unlisten = off;
      });
    return () => {
      stale = true;
      unlisten?.();
    };
  });

  /**
   * Release stable plus récente (`UpdateBanner`, sur tous les écrans) : trouvée au lancement par `checkUpdate`, puis
   * par la minuterie de Rust (toutes les 24 h, événement `UpdateAvailable`) ou depuis `AboutDialog`. Un échec de
   * vérification ne change rien ici.
   * Fermé, le bandeau ne revient pas pendant la session (état en mémoire, jamais écrit : il revient au lancement).
   */
  let update: UpdateView | null = $state(null);
  let updateDismissed = $state(false);
  /**
   * Contrôle des données, premier appel du lancement : tant qu'il n'a pas répondu (`dataChecked`), aucune autre
   * commande ne part ; s'il rend une erreur (`dataError`), `DataVersionError` s'affiche seul et plus rien ne part.
   */
  let dataChecked = $state(false);
  let dataError: DataVersionErrorView | null = $state(null);
  /**
   * Résultat de la dernière vérification (S-115) : `ChangelogDialog` en montre les versions, même si le bandeau est
   * fermé ou si le dialogue est déjà ouvert. Une release retirée en cours de session ne se voit qu'à la vérification
   * suivante qui en trouve encore une, ou à une vérification depuis `AboutDialog` (limite connue : une vérification
   * automatique qui ne trouve rien ne change rien).
   */
  let latestUpdate: UpdateView | null = $state(null);
  let changelogOpen = $state(false);
  function offerUpdate(found: UpdateView) {
    latestUpdate = found;
    if (!updateDismissed) update = found;
  }
  $effect(() => {
    if (!dataChecked || dataError !== null) return;
    let stale = false;
    let unlisten: (() => void) | undefined;
    void commands
      .checkUpdate()
      .then((result) => {
        if (!stale && result.status === "ok" && result.data !== null) offerUpdate(result.data);
      })
      .catch(() => undefined);
    void events.updateAvailable
      .listen((event) => {
        if (!stale) offerUpdate(event.payload);
      })
      .then((off) => {
        if (stale) off();
        else unlisten = off;
      });
    return () => {
      stale = true;
      unlisten?.();
    };
  });
  async function runUpdateCheck() {
    // Un rejet (panne de la commande elle-même) est un échec comme un autre.
    const result = await commands.checkUpdate().catch(() => null);
    if (result?.status !== "ok") return "failed";
    if (result.data !== null) {
      offerUpdate(result.data);
      return "available";
    }
    // La release annoncée a été retirée : ni bandeau ni changelog. Le bandeau n'est pas « fermé » pour autant.
    update = null;
    latestUpdate = null;
    changelogOpen = false;
    return "upToDate";
  }
  /** « Check for updates » d'`AboutDialog` : fermé puis rouvert pendant une vérification, il attend la même. */
  let updateCheck: ReturnType<typeof runUpdateCheck> | null = null;
  function checkForUpdates() {
    updateCheck ??= runUpdateCheck().finally(() => (updateCheck = null));
    return updateCheck;
  }
  function dismissUpdate() {
    updateDismissed = true;
    update = null;
  }
  async function openReleasePage() {
    const shown = update ?? latestUpdate;
    if (shown === null) return;
    const result = await commands.openReleasePage(shown.url);
    if (result.status !== "ok") emit({ variant: "error", text: result.error });
  }

  /** Fichiers non indexés et indexés du dépôt ouvert : lus à l'ouverture, puis tenus à jour par la surveillance. */
  let workingTree: WorkingTreeView | null = $state(null);
  // D'où que vienne le nouvel arbre (panneau de droite, terminal, commit) : avant le rendu, jamais un diff sans fichier.
  $effect.pre(() => {
    const tree = workingTree;
    untrack(() => followTree(tree));
  });

  /** Commits rendus par le dernier fetch automatique : lui seul ne ferme pas le diff d'un commit sorti du graphe. */
  let fetchedCommits: CommitView[] | null = null;
  /**
   * Un fetch ne déplace aucune branche locale : si l'une d'elles a bougé et que son ancien bout a quitté le graphe,
   * elle a été réécrite au terminal (Amend, rebase) depuis la dernière lecture, et le diff se ferme comme pour toute
   * réécriture. Un bout absent ne suffit pas : le graphe s'arrête à `COMMIT_LIMIT` commits, une branche plus ancienne
   * n'y a pas de nœud.
   */
  function rewrittenLocally(before: RepositoryView, after: RepositoryView): boolean {
    const shown = new Set(before.commits.map((c) => c.id));
    const kept = new Set(after.commits.map((c) => c.id));
    const tips = new Map(
      after.refs.filter((r) => r.kind === "branch").map((r) => [r.name, r.target]),
    );
    return before.refs.some(
      (r) =>
        r.kind === "branch" &&
        tips.get(r.name) !== r.target &&
        shown.has(r.target) &&
        !kept.has(r.target),
    );
  }
  // Le commit affiché a été remplacé (Amend ici ou au terminal, réécriture) : son diff se ferme.
  $effect.pre(() => {
    const commits = screen?.screen === "history" ? screen.repository.commits : null;
    untrack(() => {
      const shown = diff?.mode === "commit" ? diff.commit : null;
      if (shown === null || commits === null || commits === fetchedCommits) return;
      if (!commits.some((c) => c.id === shown)) diff = null;
    });
  });
  $effect(() => {
    const path = openPath;
    workingTree = null;
    const dataReady = dataChecked && dataError === null;
    if (path === null) {
      // Plus de dépôt ouvert : la surveillance du dernier s'arrête (chemin vide). Rien ne part avant le contrôle
      // des données, ni après une erreur.
      if (dataReady) void commands.watchWorkingTree("");
      return;
    }
    let stale = false;
    let unlisten: (() => void) | undefined;
    void (async () => {
      let updated = false;
      // Événement typé `WorkingTreeChanged` : émis par le cœur quand l'arbre change hors d'Octogit.
      const off = await events.workingTreeChanged.listen((event) => {
        if (stale || event.payload.path !== path) return;
        updated = true;
        workingTree = event.payload.tree;
        // Une opération lancée ou terminée au terminal émet aussi cet événement (CA-15) : `.git` est relu.
        void syncOperation(path);
      });
      if (stale) return off();
      unlisten = off;
      // La surveillance est active avant la première lecture : aucun changement ne passe entre les deux.
      // Si la surveillance échoue, l'arbre est lu quand même (sans mise à jour automatique).
      await commands.watchWorkingTree(path);
      const read = await commands.getWorkingTree(path);
      if (!stale && !updated && read.status === "ok") workingTree = read.data;
      // Opération trouvée en cours à l'ouverture du dépôt (lancée au terminal) : le bandeau l'affiche.
      if (!stale) void syncOperation(path);
    })();
    return () => {
      stale = true;
      unlisten?.();
    };
  });

  /** Stage all ou Unstage all : l'état rendu par Git remplace l'affichage sans attendre la surveillance. */
  async function moveAll(run: (path: string) => ReturnType<typeof commands.stageAll>) {
    const path = openPath;
    if (path === null) return;
    const result = await run(path);
    if (result.status === "ok" && openPath === path) workingTree = result.data;
  }

  /** Commit ou amend des fichiers indexés : le dépôt relu et l'arbre rendus par le cœur remplacent l'affichage. */
  async function commit(summary: string, description: string, amend: boolean) {
    const path = openPath;
    if (path === null) return;
    const result = await commands.commit(path, summary, description, amend);
    applyRefusable(path, result, "The commit failed.");
  }

  /**
   * `applyCommitted`, avec le refus de Git en `Toast` d'erreur (une ligne, « Details » : sa sortie brute). Le rejet
   * continue, pour que les champs gardent le message saisi ; un succès n'émet rien.
   */
  function applyRefusable(
    path: string,
    result: Awaited<ReturnType<typeof commands.commit>>,
    fallback: string,
  ) {
    try {
      applyCommitted(path, result);
    } catch (e) {
      emitGitError(typeof e === "string" ? e : fallback);
      throw e;
    }
  }

  /** Amend du seul message du dernier commit (`CommitDetail`) : même remplacement, index et arbre inchangés. */
  async function amendMessage(summary: string, description: string) {
    const path = openPath;
    if (path === null) return;
    const result = await commands.amendMessage(path, summary, description);
    applyRefusable(path, result, "The amend failed.");
  }

  function applyCommitted(path: string, result: Awaited<ReturnType<typeof commands.commit>>) {
    if (result.status !== "ok") throw result.error;
    if (openPath !== path || screen?.screen !== "history") return;
    workingTree = result.data.tree;
    // Comme après un fetch, le profil et l'écart sont ceux de l'ouverture.
    screen = {
      screen: "history",
      repository: {
        ...result.data.repository,
        profile: screen.repository.profile,
        mismatch: screen.repository.mismatch,
      } satisfies RepositoryView,
    };
  }

  /** Écart actuel entre le `.git/config` local du dépôt ouvert et son profil (`WorkingChanges` bloqué). */
  let blocked: MismatchView | null = $state(null);

  /** Le merge en cours est celui du dépôt ouvert. */
  const merging = $derived.by(() => {
    const current = operation as { path: string } | null;
    return current !== null && current.path === openPath;
  });
  /**
   * Une opération du dépôt ouvert est en cours (merge, rebase, cherry-pick, revert, y compris lancée au terminal, ou
   * conflit de Pop ou d'Apply) : checkout, Branch, Rename, Delete, Stash, Pop, merge, rebase, cherry-pick, revert,
   * reset, Fetch All, Pull et Push sont désactivés ; le cœur les refuse aussi.
   */
  const operationBlocked = $derived(merging);
  /** `ConflictResolver` est l'écran visible (pas de `ProfileSettings` par-dessus). */
  const resolverShown = $derived(merging && resolverOpen && !settingsOpen && !paletteSettingsOpen);

  /** Hauteur mesurée d'`UpdateBanner`. */
  let updateBannerHeight = $state(0);
  /** Hauteur d'`OperationBanner` quand elle est affichée : `UpdateBanner` s'empile dessous. */
  const operationBannerOffset = $derived(merging && operation !== null ? bannerHeight || 40 : 0);
  const updateBannerShown = $derived(update !== null && !updateDismissed);

  // La hauteur des bandeaux (opération, puis mise à jour dessous) est retirée de celle des écrans (variable lue par chacun).
  $effect(() => {
    const root = document.documentElement;
    const total = operationBannerOffset + (updateBannerShown ? updateBannerHeight || 36 : 0);
    if (total > 0) root.style.setProperty("--banner-h", `${total}px`);
    else root.style.removeProperty("--banner-h");
    return () => root.style.removeProperty("--banner-h");
  });

  /** Pourquoi Continue est désactivé malgré des fichiers tous résolus : identité non conforme ou « No profile ». */
  const continueReason = $derived.by(() => {
    const mismatch = blocked as MismatchView | null;
    const current = screen as LaunchState | null;
    if (mismatch) return `Identity does not match profile ${mismatch.profileName}.`;
    return current?.screen === "history" && !current.repository.profile ? "No profile" : null;
  });

  /**
   * Refus d'identité d'un geste (S-91) : merge, rebase, rebase interactif, Start rebase, Cherry-pick, Revert, « Delete
   * from origin ». Il passe avant tout autre contrôle du geste ; un seul `Toast` d'erreur, sans « Details ». Rend
   * `true` si le geste est refusé (rien ne doit alors être lancé).
   */
  function refuseIdentity(): boolean {
    if (continueReason === null) return false;
    emit({ variant: "error", text: continueReason });
    return true;
  }

  let identitySeq = 0;
  /** Dernière relecture du dépôt lancée (`refreshRepository`) ; `show` l'avance aussi. */
  let repositorySeq = 0;
  /** Dernière ouverture lancée (`open`, `switchProfile`) ; `show` l'avance aussi : seule la plus récente s'affiche. */
  let openSeq = 0;

  /**
   * Relit l'écart : le badge et l'état bloqué suivent le `.git/config` tel qu'il est maintenant
   * (changement fait au terminal, ou « Fix repository identity »). Seule la dernière lecture lancée compte : une
   * lecture partie avant un changement de profil et arrivée après fermerait `IdentityMismatch`.
   */
  async function refreshIdentity(path: string) {
    const seq = ++identitySeq;
    const found = await commands.getIdentityMismatch(path);
    if (seq !== identitySeq || openPath !== path || screen?.screen !== "history") return;
    blocked = found;
    const profile = screen.repository.profile;
    if (profile && profile.conform !== (found === null)) {
      screen = {
        screen: "history",
        repository: {
          ...screen.repository,
          profile: { ...profile, conform: found === null },
          mismatch: found === null ? null : screen.repository.mismatch,
        },
      };
    }
  }

  /**
   * Relit le dépôt (refs, `ahead` / `behind`) dès qu'une branche, un tag ou un worktree change hors d'Octogit
   * (événement du cœur), et au retour dans la fenêtre pour le reste.
   * L'affichage n'est remplacé que si les commits, les refs ou les worktrees ont changé ; profil et écart
   * sont gardés. Un worktree lié est relu sans rien écrire : il n'entre pas dans les dépôts récents ; retiré ou
   * supprimé, il laisse la place au principal.
   */
  async function refreshRepository(path: string) {
    const seq = ++repositorySeq;
    const linked = worktrees().some((w) => w.current && !w.main);
    const result = await (linked ? commands.readRepository(path) : commands.openRepository(path));
    // Lectures hors du fil principal : une relecture plus récente, ou un dépôt affiché depuis, l'emporte.
    if (seq !== repositorySeq) return;
    if (result.status !== "ok") {
      if (linked && openPath === path && (await leaveMissingWorktree(path))) return;
      // Lecture en échec : le graphe de la dernière lecture réussie reste affiché, un `Toast` d'erreur l'annonce.
      if (openPath === path)
        emitGitError(
          result.error.kind === "notARepository"
            ? `${result.error.name} is not a Git repository.`
            : `Repository not found: ${result.error.path}`,
        );
      return;
    }
    if (openPath === path) showReread(result.data);
  }

  /** Le dépôt affiché, relu : il remplace l'affichage s'il a changé, profil et écart gardés. */
  function showReread(read: RepositoryView) {
    if (screen?.screen !== "history") return;
    const current = screen.repository;
    if (
      JSON.stringify([read.refs, read.commits, read.worktrees]) ===
      JSON.stringify([current.refs, current.commits, current.worktrees])
    )
      return;
    screen = {
      screen: "history",
      repository: {
        ...read,
        profile: current.profile,
        mismatch: current.mismatch,
      } satisfies RepositoryView,
    };
  }

  /**
   * Relecture de `path` faite après un échec, partie quand `repositorySeq` valait `seq`. Elle est toujours affichée :
   * le cœur tient ses refs pour montrées et ne rapporterait plus ce qui a changé. Une relecture lancée depuis
   * l'emporte ; une plus ancienne, encore en route, ne la remplacera pas.
   */
  function showRereadAfterFailure(path: string, seq: number, read: RepositoryView) {
    if (openPath !== path || seq !== repositorySeq) return;
    repositorySeq++;
    showReread(read);
  }

  /** Commits à pousser du dépôt ouvert et leur classement (J-13), avec le dépôt qu'ils concernent. */
  let pushCheckState = $state<{ path: string; check: PushCheckView | null } | null>(null);
  const pushCheck = $derived(pushCheckState?.path === openPath ? pushCheckState.check : null);
  let pushCheckSeq = 0;

  /** Relit le classement des commits à pousser (relu à chaque appel côté cœur : un commit fait au terminal compte). */
  async function refreshPushCheck(path: string) {
    const seq = ++pushCheckSeq;
    const check = await commands.getPushCheck(path);
    if (seq !== pushCheckSeq || openPath !== path) return;
    pushCheckState = { path, check };
  }

  /** Réécriture de commits déjà poussés du dépôt ouvert (`PushButton` « Force push »), avec le dépôt concerné. */
  let rewriteState = $state<{ path: string; view: ForcePushView | null } | null>(null);
  const rewritten = $derived(rewriteState?.path === openPath && rewriteState.view !== null);
  let rewriteSeq = 0;

  /** Relit la réécriture locale (relue à chaque appel côté cœur : un amend ou un rebase au terminal compte). */
  async function refreshRewrite(path: string) {
    const seq = ++rewriteSeq;
    const view = await commands.getForcePushCheck(path);
    if (seq !== rewriteSeq || openPath !== path) return;
    rewriteState = { path, view };
    // La branche ou sa distante a bougé depuis le premier clic : la confirmation en attente ne vaut plus.
    if (forcePush?.phase === "armed" && !sameRewrite(forcePush.view, view)) forcePush = null;
  }

  // Ouverture, puis chaque remplacement du dépôt (fetch, commit, push, pull, changement de profil) relit le classement.
  $effect(() => {
    const path = openPath;
    void (screen?.screen === "history" ? screen.repository : null);
    if (path !== null) {
      void refreshPushCheck(path);
      void refreshRewrite(path);
    }
  });

  // Un changement du `.git/config` (événement du cœur) ou le retour dans la fenêtre relit l'écart.
  $effect(() => {
    const path = openPath;
    void openCount;
    blocked = null;
    if (path === null) return;
    let stale = false;
    let unlisten: (() => void) | undefined;
    let unlistenRepository: (() => void) | undefined;
    const refresh = () => {
      if (stale) return;
      void refreshIdentity(path);
      void refreshPushCheck(path);
      void refreshRewrite(path);
    };
    const onFocus = () => {
      refresh();
      if (!stale) {
        void refreshRepository(path);
        // Retour dans Octogit : une opération lancée ou terminée au terminal entre-temps est relue.
        void syncOperation(path);
      }
    };
    void (async () => {
      const off = await events.repoConfigChanged.listen((event) => {
        if (event.payload.path === path) refresh();
      });
      if (stale) return off();
      unlisten = off;
      refresh();
    })();
    void events.repositoryChanged
      .listen((event) => {
        if (!stale && event.payload.path === path) void refreshRepository(path);
      })
      .then((off) => {
        if (stale) off();
        else unlistenRepository = off;
      });
    window.addEventListener("focus", onFocus);
    return () => {
      stale = true;
      unlisten?.();
      unlistenRepository?.();
      window.removeEventListener("focus", onFocus);
    };
  });

  /** « Fix repository identity » : écrit les valeurs du profil dans le `.git/config` local, puis relit l'écart. */
  async function fixIdentity() {
    const path = openPath;
    if (path === null) return;
    const result = await commands.overwriteIdentity(path);
    if (result.status !== "ok") throw result.error;
    await refreshIdentity(path);
  }

  /** Adresse e-mail effective des commits du dépôt ouvert (`.git/config` local), relue si le profil change d'état. */
  let commitEmail: string | null = $state(null);
  $effect(() => {
    const path = openPath;
    void (screen?.screen === "history" ? screen.repository.profile?.conform : null);
    commitEmail = null;
    if (path === null) return;
    let stale = false;
    void commands.getCommitEmail(path).then((email) => {
      if (!stale) commitEmail = email;
    });
    return () => {
      stale = true;
    };
  });

  /** Dossiers repliés de `BranchSidebar` pour le dépôt ouvert, relus à chaque changement de dépôt. */
  let collapsedFolders: string[] = $state([]);
  $effect(() => {
    const path = openPath;
    collapsedFolders = [];
    if (path === null) return;
    let stale = false;
    void commands.getCollapsedFolders(path).then((folders) => {
      if (!stale) collapsedFolders = folders;
    });
    return () => {
      stale = true;
    };
  });

  /** Largeur du graphe réglée pour le dépôt ouvert (pixels), ou `null` : défaut calculé. Relue à chaque changement de dépôt. */
  let graphWidth: number | null = $state(null);
  $effect(() => {
    const path = openPath;
    graphWidth = null;
    if (path === null) return;
    let stale = false;
    void commands.getGraphWidth(path).then((width) => {
      if (!stale) graphWidth = width;
    });
    return () => {
      stale = true;
    };
  });

  async function setGraphWidth(width: number | null) {
    graphWidth = width;
    if (openPath !== null) await commands.setGraphWidth(openPath, width);
  }

  /** Hauteurs et repli des sections de `BranchSidebar`, globaux : lus au lancement, mis à jour à chaque geste. */
  let sectionLayout: SectionLayoutView = $state({ heights: {}, collapsed: [] });

  async function setSectionHeight(section: string, height: number | null) {
    const heights = { ...sectionLayout.heights };
    if (height === null) delete heights[section];
    else heights[section] = height;
    sectionLayout = { ...sectionLayout, heights };
    await commands.setSectionHeight(section, height);
  }

  async function toggleSection(section: string, collapsed: boolean) {
    const others = sectionLayout.collapsed.filter((s) => s !== section);
    sectionLayout = { ...sectionLayout, collapsed: collapsed ? [...others, section] : others };
    await commands.setSectionCollapsed(section, collapsed);
  }

  /** Thème choisi, global : lu au lancement, écrit à chaque clic de `ThemeSwitch` ; System tant que rien n'est lu. */
  let theme: Theme = $state("system");
  /** Apparence de macOS (suivie à chaud) ; avant la lecture de la fenêtre, celle du moteur web. */
  let systemDark = $state(window.matchMedia("(prefers-color-scheme: dark)").matches);

  const shownTheme = $derived(effectiveTheme(theme, systemDark));

  /** Palette de chaque thème et Halo choisis, globaux : lus au lancement ; Neon et coché tant que rien n'est lu. */
  let palettes: Palettes = $state({ dark: "neon", light: "neon" });
  let halo = $state(true);
  /** Palettes personnelles lisibles, par ordre alphabétique. */
  let customPalettes: CustomPaletteView[] = $state.raw([]);

  /**
   * Le thème effectif, sa palette et le Halo sont posés sur la racine du document, au-dessus de tous les écrans et
   * dialogues : attributs, et variables CSS pour une palette personnelle, qui l'emportent sur `tokens.css`. Ni le dépôt
   * ni l'écran ne sont remontés, sélection et défilement restent.
   */
  $effect(() => {
    const { dataset, style } = document.documentElement;
    dataset.theme = shownTheme;
    dataset.palette = palettes[shownTheme];
    dataset.halo = halo ? "on" : "off";
    const custom = customPalettes.find((p) => p.id === palettes[shownTheme]);
    for (const token of TOKENS) {
      if (custom) style.setProperty(`--${token}`, custom.colors[token]);
      else style.removeProperty(`--${token}`);
    }
  });

  async function choosePalettes(next: Palettes) {
    palettes = next;
    const result = await commands.setPalettes(next);
    if (result.status !== "ok") emit({ variant: "error", text: result.error });
  }

  /** Palettes personnelles changées : l'interface les prend, et un thème qui a perdu la sienne revient à Neon. */
  async function applyCustomPalettes(next: CustomPaletteView[]) {
    customPalettes = readable(next);
    const chosen = usable(palettes, customPalettes);
    if (chosen.dark !== palettes.dark || chosen.light !== palettes.light)
      await choosePalettes(chosen);
  }

  async function savePalette(palette: CustomPaletteView) {
    const saved = unwrap(await commands.saveCustomPalette(palette));
    await applyCustomPalettes([...customPalettes.filter((p) => p.id !== saved.id), saved]);
    return saved;
  }

  async function deletePalette(id: string) {
    unwrap(await commands.deleteCustomPalette(id));
    await applyCustomPalettes(customPalettes.filter((p) => p.id !== id));
  }

  async function chooseHalo(next: boolean) {
    halo = next;
    await commands.setHalo(next);
  }

  async function chooseTheme(next: Theme) {
    theme = next;
    await commands.setTheme(next);
    await applyWindowTheme(next);
    systemDark = await systemIsDark();
  }

  onMount(() => {
    let stop = () => {};
    let gone = false;
    void watchSystem((dark) => (systemDark = dark)).then((unwatch) => {
      if (gone) unwatch();
      else stop = unwatch;
    });
    return () => {
      gone = true;
      stop();
    };
  });

  /** Action par défaut de `SyncButton`, globale : lue au lancement, écrite à chaque choix du menu. */
  let syncAction: SyncAction = $state("fetchAll");
  /** Dépôt dont un Fetch All lancé par `SyncButton` est en cours (`null` : aucun). */
  let syncingPath: string | null = $state(null);

  /** Branche courante du dépôt affiché, avec son remote de suivi (`null` : « Not published ») et son retard. */
  function currentBranch(): { name: string; remote: string | null; behind: number } | null {
    if (screen?.screen !== "history") return null;
    const current = screen.repository.refs.find((r) => r.kind === "branch" && r.current);
    if (current === undefined) return null;
    const remote = current.upstream ? current.upstream.split("/")[0] : null;
    return { name: current.name, remote, behind: current.behind };
  }

  /** Refus ou échec d'un geste : `Toast` d'erreur (une ligne, et « Details » si Git a produit une sortie). */
  function emitGitError(text: string, variant: "error" | "offline" = "error"): number {
    const { message, details } = splitGitError(text);
    return emit({ variant, text: message, details });
  }

  /**
   * Échec d'un fetch, d'un Fetch All, d'un Pull ou d'un Push : son `kind` choisit le type du `Toast`, hors ligne
   * pour une coupure du réseau, erreur pour tout autre échec (refus d'authentification, refus d'Octogit…).
   */
  function emitSyncFailure(failure: { kind: "offline" | "failed"; message: string }): number {
    return emitGitError(failure.message, failure.kind === "offline" ? "offline" : "error");
  }

  async function chooseSyncAction(action: SyncAction) {
    syncAction = action;
    await commands.setSyncAction(action);
  }

  /** Clic sur `SyncButton` : lance l'action par défaut (Fetch All, Pull ff-only ou Pull rebase), une seule à la fois. */
  async function sync() {
    const path = openPath;
    if (path === null || networkActionRunning() || operationBlocked) return;
    syncingPath = path;
    try {
      if (syncAction === "fetchAll") await fetchAll(path);
      else await pull(path, syncAction === "pullRebase");
    } finally {
      syncingPath = null;
    }
  }

  /** Dépôt dont un push lancé par `PushButton` est en cours (`null` : aucun). */
  let pushingPath: string | null = $state(null);
  /** Liste des remotes de `PushButton` ouverte (branche « Not published », dépôt sans `origin`), avec son dépôt. */
  let pushRemotes: { path: string; remotes: string[] } | null = $state(null);
  /** Lecture des remotes en cours (clic sur `PushButton` pas encore tranché) : un second clic est ignoré. */
  let listingRemotes = false;

  /**
   * Une action réseau de `SyncButton` ou de `PushButton` tourne (Fetch All, Pull, Push, publication, Force push,
   * Fix commit identity) : l'autre bouton n'en lance aucune. Le garde est ici, dans l'interface : `runFetchNow`
   * sérialise aussi les appels, mais un clic ne doit même pas partir.
   */
  function networkActionRunning(): boolean {
    return (
      syncingPath !== null ||
      pushingPath !== null ||
      fixingCommitsPath !== null ||
      forcePush?.phase === "sending" ||
      listingRemotes
    );
  }

  /**
   * Clic sur `PushButton` : pousse la branche courante (ou la publie sur `origin`), un seul push à la fois, sous
   * la même garde que le fetch (jamais en même temps qu'un fetch du même dépôt). Le dépôt relu remplace
   * l'affichage (refs, `ahead`, suivi) ; profil et écart sont gardés. Un succès émet un `Toast` simple ; un
   * refus (distante en avance) ou un échec laisse le dépôt tel quel et émet un `Toast` d'erreur. Une branche
   * « Not published » d'un dépôt sans `origin` mais avec un remote ouvre d'abord la liste des remotes (rien
   * n'est poussé avant le choix).
   */
  async function push() {
    const path = openPath;
    if (path === null || networkActionRunning() || pushRemotes !== null || operationBlocked) return;
    const published = currentBranch()?.remote != null;
    if (!published) {
      listingRemotes = true;
      let remotes: string[];
      try {
        remotes = await commands.listPushRemotes(path);
      } finally {
        listingRemotes = false;
      }
      if (openPath !== path) return;
      if (remotes.length > 0) {
        if (!networkActionRunning()) pushRemotes = { path, remotes };
        return;
      }
    }
    await runPush(path, currentBranch()?.remote ?? "origin", () => commands.pushRepository(path));
  }

  /** Choix d'un remote dans la liste de `PushButton` : la branche y est publiée (même nom, devient suivie). */
  async function pushToRemote(remote: string) {
    const choice = pushRemotes;
    pushRemotes = null;
    if (choice === null || openPath !== choice.path || networkActionRunning() || operationBlocked)
      return;
    await runPush(choice.path, remote, () => commands.pushRepositoryTo(choice.path, remote));
  }

  async function runPush(
    path: string,
    remote: string,
    send: () => ReturnType<typeof commands.pushRepository>,
  ) {
    pushingPath = path;
    const branch = currentBranch()?.name ?? "";
    try {
      await runFetchNow(path, async () => {
        const result = await send();
        if (result.status !== "ok") {
          emitSyncFailure(result.error);
          return;
        }
        emit({ variant: "success", text: `Pushed ${branch} to ${remote}.` });
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        screen = {
          screen: "history",
          repository: {
            ...result.data,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      pushingPath = null;
    }
  }

  /**
   * Force push demandé par `PushButton` : `reading` (premier clic, réécriture en cours de relecture), `armed` (la
   * confirmation attend le second clic ; `view.expected` est le bail, figé au premier clic) ou `sending`. `key` est
   * l'état affiché au premier clic (`forceKey`) : la confirmation ne survit pas à son changement.
   */
  let forcePush = $state.raw<
    | { phase: "reading"; path: string; key: string }
    | { phase: "armed" | "sending"; path: string; key: string; view: ForcePushView }
    | null
  >(null);
  const forcePhase: ForcePushPhase | null = $derived(
    forcePush !== null && forcePush.path === openPath ? forcePush.phase : null,
  );
  const forceWarning = $derived(
    forcePush?.phase === "armed" ? overwriteWarning(forcePush.view) : null,
  );

  /**
   * Ce dont dépend une confirmation en attente : l'ouverture du dépôt, le graphe ou un diff à sa place, la branche
   * courante, son sommet, sa branche distante et le sommet de celle-ci. `null` : aucune confirmation possible (autre écran ou écran par-dessus
   * `History`, opération en cours, identité ou commit fautif, branche sans suivi).
   */
  const forceKey = $derived.by(() => {
    if (screen?.screen !== "history" || dataError !== null || settingsOpen) return null;
    if (covered) return null;
    const { path, profile, refs } = screen.repository;
    if (operationBlocked || blocked !== null || !profile || pushCheck?.reason) return null;
    const branch = refs.find((r) => r.kind === "branch" && r.current);
    if (!branch?.upstream) return null;
    const upstream = refs.find((r) => r.kind === "remote" && r.name === branch.upstream);
    return JSON.stringify([
      openCount,
      diff !== null,
      path,
      branch.name,
      branch.target,
      branch.upstream,
      upstream?.target ?? null,
    ]);
  });

  $effect(() => {
    if (forcePush !== null && forcePush.phase !== "sending" && forcePush.key !== forceKey)
      forcePush = null;
  });

  function cancelForcePush() {
    if (forcePush?.phase !== "sending") forcePush = null;
  }

  /**
   * Premier clic sur `PushButton` après une réécriture : la relit et fige la ref de suivi lue (le bail du force
   * push), puis attend le second clic. Rien n'est poussé ; annulée pendant la lecture, ou plus de réécriture à la
   * relecture : pas de confirmation.
   */
  async function askForcePush() {
    const key = forceKey;
    const path = openPath;
    if (path === null || key === null || forcePush !== null || networkActionRunning()) return;
    const asked = { phase: "reading" as const, path, key };
    forcePush = asked;
    // Une relecture partie avant ce clic et arrivée après ne remplace pas celle-ci.
    rewriteSeq++;
    let view: ForcePushView | null = null;
    try {
      view = await commands.getForcePushCheck(path);
    } catch {
      // Lecture impossible : pas de confirmation.
    }
    if (openPath === path) rewriteState = { path, view };
    if (forcePush === asked) forcePush = view === null ? null : { ...asked, phase: "armed", view };
  }

  /**
   * Second clic : relit d'abord la réécriture (la branche a pu bouger au terminal sans que l'affichage le sache ;
   * alors rien n'est poussé et le bouton revient au repos), puis `--force-with-lease` avec le SHA lu au premier clic,
   * sous la même garde que le fetch et le push. Réussi : le dépôt relu remplace l'affichage (profil et écart gardés).
   * Refus du bail ou échec : un `Toast`, rien n'a changé.
   */
  async function confirmForcePush() {
    if (forcePush?.phase !== "armed" || forcePush.key !== forceKey || networkActionRunning())
      return;
    const { path, view } = forcePush;
    forcePush = { ...forcePush, phase: "sending" };
    try {
      await runFetchNow(path, async () => {
        rewriteSeq++;
        const now = await commands.getForcePushCheck(path);
        if (!sameRewrite(view, now)) {
          if (openPath === path) rewriteState = { path, view: now };
          return;
        }
        const result = await commands.forcePushRepository(path, view.expected);
        if (result.status !== "ok") {
          emitSyncFailure(result.error);
          return;
        }
        if (result.data.kind === "refused") {
          emit({
            variant: "error",
            text: `Force push refused. ${view.upstream} received a commit since the last fetch. Nothing was overwritten.`,
            details: result.data.output.trim() || undefined,
          });
          return;
        }
        emit({ variant: "success", text: `Force pushed ${view.branch} to ${view.remote}.` });
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        // Plus rien à écraser : sans attendre la relecture, le bouton redevient « Push », désactivé.
        rewriteSeq++;
        rewriteState = { path, view: null };
        screen = {
          screen: "history",
          repository: {
            ...result.data.repository,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
      });
    } catch (e) {
      const cause = e instanceof Error ? e.message : typeof e === "string" ? e : "";
      emitGitError(`Force push failed.\n${cause}`.trim());
    } finally {
      forcePush = null;
    }
  }

  /** Dépôt dont une réécriture « Fix commit identity » est en cours (`null` : aucune). */
  let fixingCommitsPath: string | null = $state(null);

  /**
   * Clic sur « Fix commit identity » de `PushButton` : réécrit les commits à pousser fautifs, une seule réécriture à
   * la fois, sous la même garde que le fetch et le push (jamais en même temps qu'un fetch du même dépôt). Le dépôt
   * relu remplace l'affichage (profil et écart gardés) ; le classement des commits est alors relu (plus de fautif,
   * marques du graphe retirées). Un refus (modifications non commitées, garde d'identité, signature) ou un échec
   * laisse le dépôt tel quel et affiche son message près du bouton.
   */
  async function fixCommitIdentity() {
    const path = openPath;
    if (path === null || networkActionRunning()) return;
    fixingCommitsPath = path;
    try {
      await runFetchNow(path, async () => {
        const result = await commands.fixCommitIdentity(path);
        if (result.status !== "ok") {
          emitGitError(result.error);
          return;
        }
        if (result.data.kind === "refused") {
          emitGitError(result.data.message);
          return;
        }
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        screen = {
          screen: "history",
          repository: {
            ...result.data.repository,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      fixingCommitsPath = null;
    }
  }

  /**
   * Pull (fast-forward only ou rebase) du dépôt ouvert, sous la même garde que le fetch (un seul échange réseau à la
   * fois par dépôt). Le dépôt relu remplace l'affichage (refs, `ahead` / `behind`), l'arbre de travail est relu, et
   * `FetchStatus` repart de l'instant du succès (le pull récupère d'abord la distante). Un succès émet un `Toast`
   * simple (« Already up to date. » si la branche n'avait aucun retard avant le lancement) ; un refus ou un échec
   * laisse le dépôt tel quel et émet un `Toast` d'erreur. Un conflit de rebase n'émet rien : `ConflictResolver`
   * prend le relais.
   */
  async function pull(path: string, rebase: boolean) {
    const before = currentBranch();
    try {
      await runFetchNow(path, async () => {
        const result = await commands.pullRepository(path, rebase);
        if (result.status !== "ok") {
          emitSyncFailure(result.error);
          return;
        }
        if (!result.data.conflict) {
          if (before !== null && before.behind === 0) {
            emit({ variant: "neutral", text: "Already up to date." });
          } else {
            emit({
              variant: "success",
              text: `Pulled ${before?.name ?? ""} from ${before?.remote ?? "origin"}.`,
            });
          }
        }
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        screen = {
          screen: "history",
          repository: {
            ...result.data.repository,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
        lastFetched = Date.now() / 1000;
        fetchOffline = false;
        const tree = await commands.getWorkingTree(path);
        if (tree.status === "ok" && openPath === path) workingTree = tree.data;
        // Pull (rebase) arrêté sur un conflit : le rebase reste en cours, `ConflictResolver` s'ouvre.
        if (result.data.conflict) await syncOperation(path, true);
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    }
  }

  /**
   * Fetch All (tous les remotes, avec prune) du dépôt, sous la garde du fetch automatique.
   * Comme lui : le dépôt relu remplace l'affichage si les refs ont changé (profil et écart gardés) et
   * `FetchStatus` repart de l'instant du succès ; un échec garde le dernier âge (états d'erreur : S-55).
   */
  async function fetchAll(path: string) {
    try {
      await runFetchNow(path, async () => {
        const result = await commands.fetchAllRepository(path);
        if (result.status !== "ok") {
          // Échec de Git : `Toast` d'erreur (message d'une ligne et « Details ») ; le dernier âge est gardé.
          emitSyncFailure(result.error);
          if (screen?.screen === "history" && screen.repository.path === path) {
            fetchOffline = result.error.kind === "offline";
          }
          return;
        }
        emit({ variant: "success", text: "Fetched all remotes." });
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        fetchOffline = false;
        fetchFailureGate.succeeded();
        if (result.data !== null)
          screen = {
            screen: "history",
            repository: {
              ...result.data,
              profile: screen.repository.profile,
              mismatch: screen.repository.mismatch,
            } satisfies RepositoryView,
          };
        lastFetched = Date.now() / 1000;
      });
    } catch {
      // Échec : l'affichage garde le dernier fetch réussi.
    }
  }

  /** Worktrees du dépôt ouvert. */
  const worktrees = () => (screen?.screen === "history" ? screen.repository.worktrees : []);

  /** Autre worktree qui occupe la branche `name` (ou la locale d'une `origin/…`), ou `null` si elle est libre. */
  const occupant = (name: string) =>
    screen?.screen === "history" ? occupantOf(worktrees(), screen.repository.refs, name) : null;

  /**
   * « Open worktree » (menu, double-clic, Entrée, ou tout checkout d'une branche occupée) : affiche ce worktree dans
   * `History`, dans la même fenêtre, sans l'ajouter aux dépôts récents. Celui déjà ouvert : sans effet. Un dossier
   * disparu : un `Toast` d'erreur, l'affichage reste.
   */
  async function openWorktree(path: string) {
    const from = openPath;
    if (from === null || checkoutPath !== null || operationBlocked) return;
    const target = worktrees().find((w) => w.path === path);
    if (target === undefined || target.current) return;
    checkoutNotice = null;
    checkoutStarts += 1;
    const notFound = () => emit({ variant: "error", text: `Folder not found: ${path}` });
    if (target.missing) {
      notFound();
      return;
    }
    const seq = ++openSeq;
    const result = await commands.openWorktree(path);
    if (seq !== openSeq) return;
    if (result.status === "ok") {
      // Le premier clic du double-clic a pu choisir la branche comme celle qui reçoit : au retour, elle ne l'est plus.
      refSelection = null;
      await show(result.data);
      return;
    }
    notFound();
    // Disparu depuis la dernière lecture : la section le montre atténué.
    if (openPath === from) await refreshRepository(from);
  }

  /**
   * Le worktree lié affiché (`path`) n'est plus là, retiré au terminal ou supprimé à la main : le principal prend sa
   * place (un autre worktree dans un dépôt bare), même pendant une opération, partie avec lui. Un `Toast` dit pourquoi
   * l'affichage a changé. Rend `false` si aucun autre worktree ne s'ouvre : l'affichage reste.
   */
  async function leaveMissingWorktree(path: string): Promise<boolean> {
    const next = listedWorktrees(worktrees()).find((w) => !w.current && !w.missing);
    if (next === undefined) return false;
    const seq = openSeq;
    const result = await commands.openWorktree(next.path);
    // Un autre dépôt demandé ou affiché depuis (ou ce même retour, déjà fait) l'emporte.
    if (seq !== openSeq || openPath !== path) return true;
    if (result.status !== "ok") return false;
    // Toujours là, vu du principal : c'est sa lecture qui a échoué, il reste affiché.
    if (result.data.worktrees.some((w) => w.path === path && !w.missing)) return false;
    refSelection = null;
    operation = null;
    resolverOpen = false;
    abortAsk = false;
    emit({ variant: "error", text: `Folder not found: ${path}` });
    await show(result.data, { keepSettings: true });
    return true;
  }

  /**
   * Une lecture ou un fetch automatique de `path` a échoué. L'échec arrive souvent avant l'événement de la
   * surveillance : `path` est relu ici, sans rien écrire, et si c'est un worktree lié qui n'est plus là, le principal
   * prend sa place. `true` : `path` n'est plus affiché, l'échec ne s'annonce pas.
   */
  async function goneAfterReread(path: string): Promise<boolean> {
    if (openPath === path && worktrees().some((w) => w.current && !w.main)) {
      const seq = repositorySeq;
      const read = await commands.readRepository(path);
      if (read.status === "ok") showRereadAfterFailure(path, seq, read.data);
      else if (openPath === path) return leaveMissingWorktree(path);
    }
    return openPath !== path;
  }

  /**
   * « Delete local » de `name` a échoué : le dépôt est relu, sans rien écrire, et affiché. `true` : l'échec ne
   * s'annonce pas, la branche (supprimée hors d'Octogit) ou le worktree affiché a disparu.
   */
  async function branchGoneAfterReread(path: string, name: string): Promise<boolean> {
    const seq = repositorySeq;
    const read = await commands.readRepository(path);
    if (read.status !== "ok") return goneAfterReread(path);
    if (openPath !== path) return true;
    showRereadAfterFailure(path, seq, read.data);
    return !read.data.refs.some((r) => r.kind === "branch" && r.name === name);
  }

  /** Dépôt dont un checkout est en cours (`null` : aucun) : un seul à la fois. */
  let checkoutPath: string | null = $state(null);
  /** Nombre de checkouts lancés : `BranchSidebar` s'en sert pour fermer son volet flottant. */
  let checkoutStarts = $state(0);
  /** Message d'une ligne du dernier checkout refusé ou échoué, avec le dépôt concerné ; effacé au prochain geste. */
  let checkoutNotice: { path: string; text: string } | null = $state(null);
  /** `RefContextMenu` ouvert sur une branche (clic droit, touche menu, Maj+F10). */
  let refMenu: RefMenuTarget | null = $state(null);
  /** Branche sélectionnée par un clic comme celle qui reçoit (merge, rebase), ou `null` ; vit jusqu'à un autre clic ou un autre dépôt. */
  let refSelection: RefSelection | null = $state(null);

  /** Un clic sur une branche la sélectionne, un nouveau clic sur la même la désélectionne ; tags et stashes sont sans effet. */
  function selectRef(name: string) {
    if (screen?.screen !== "history" || openPath === null) return;
    refSelection = toggleSelection(screen.repository.refs, refSelection, openPath, name);
  }

  /** Sélection valable : celle du dépôt ouvert, tant que la branche existe (un autre dépôt l'oublie). */
  const selectedRef = $derived.by(() => {
    if (screen?.screen !== "history") return null;
    return activeSelection(screen.repository.refs, refSelection, openPath);
  });

  /** Branche qui reçoit : la sélection si elle existe encore, sinon la branche courante, sinon aucune. */
  const receiving = $derived.by(() => {
    if (screen?.screen !== "history") return null;
    return resolveReceiving(screen.repository.refs, refSelection, openPath);
  });

  /** Le commit du menu porte-t-il une branche locale ou une `origin/…` ? */
  const menuCommitCarriesBranch = $derived.by(() => {
    if (refMenu?.kind !== "commit" || screen?.screen !== "history") return false;
    const commit = refMenu.commit;
    return screen.repository.refs.some(
      (r) => (r.kind === "branch" || r.kind === "remote") && r.target === commit,
    );
  });

  /**
   * Nombre de parents du commit visé par le menu (le commit, ou celui vers lequel pointe l'`origin/…`), lu des lignes
   * du graphe sans nouvelle lecture ; `null` : menu d'une autre sorte, ou commit hors du graphe lu.
   */
  const menuParentCount = $derived.by(() => {
    if (screen?.screen !== "history" || refMenu === null) return null;
    let id: string | undefined;
    if (refMenu.kind === "commit") id = refMenu.commit;
    else if (refMenu.kind === "remote") {
      const name = refMenu.name;
      id = screen.repository.refs.find((r) => r.name === name)?.target;
    }
    if (id === undefined) return null;
    const row = screen.repository.commits.find((c) => c.id === id);
    return row === undefined ? null : parentCount(row);
  });

  const currentBranchName = () =>
    screen?.screen === "history"
      ? (screen.repository.refs.find((r) => r.kind === "branch" && r.current)?.name ?? null)
      : null;

  /**
   * Merge (`source` dans `receiving`, toujours avec un commit de merge) ou rebase (`receiving` sur `source`), sans
   * dialogue, la branche qui reçoit étant déjà la courante. Même garde que le stash ; le dépôt et l'arbre relus
   * remplacent l'affichage, sans changer d'écran ; aucun `Toast` de succès. « Already up to date. » est un `Toast`
   * simple ; un refus ou une erreur de Git est un `Toast` d'erreur (« Details » pour la sortie brute).
   */
  async function integrate(kind: "merge" | "rebase", source: string, receivingName: string) {
    const path = openPath;
    if (path === null || screen?.screen !== "history") return;
    let stopped = false;
    try {
      await runStash(async (p) => {
        const result =
          kind === "rebase"
            ? await commands.rebaseBranch(p, source, receivingName)
            : await commands.mergeBranch(p, source, receivingName);
        stopped = result.status === "ok" && result.data.conflict;
        return result;
      });
      // Merge ou rebase arrêté sur un conflit : il reste en cours, `ConflictResolver` s'ouvre par-dessus `History`.
      if (stopped) await syncOperation(path, true);
    } catch (e) {
      const text = typeof e === "string" ? e : "The action failed.";
      if (text === "Already up to date.") emit({ variant: "neutral", text });
      else emitGitError(text);
    }
  }

  /**
   * Entrée Merge ou Rebase du menu : checkout de la branche qui reçoit si elle n'est pas la courante (un refus, une
   * confirmation ou un échec arrête là), puis l'opération. Une branche qui reçoit occupée par un autre worktree ne peut
   * pas devenir la courante : refus par un `Toast`, rien n'est lancé.
   */
  async function integrateFromMenu(
    kind: "merge" | "rebase",
    source: string,
    receivingName: string,
  ) {
    if (refuseIdentity()) return;
    const occupied = receivingName === currentBranchName() ? null : occupant(receivingName);
    if (occupied !== null) {
      emit({ variant: "error", text: `${checkedOutText(occupied)}.` });
      return;
    }
    await runIntegrate({
      receiving: receivingName,
      currentBranch: currentBranchName,
      checkout: (name) => checkout(name),
      integrate: () => integrate(kind, source, receivingName),
      dirty: () =>
        workingTree !== null &&
        (workingTree.staged.length > 0 ||
          workingTree.unstaged.some((f) => f.status !== "added" && f.status !== "untracked")),
    });
  }

  /** Ouvre le menu d'une branche locale, d'une `origin/…`, d'un stash ou d'un tag (Push tag, Delete tag). */
  function openRefMenu(name: string, event: MouseEvent) {
    event.preventDefault();
    if (screen?.screen !== "history") return;
    const found = screen.repository.refs.find(
      (r) =>
        r.name === name &&
        (r.kind === "branch" || r.kind === "remote" || r.kind === "stash" || r.kind === "tag"),
    );
    if (
      !found ||
      (found.kind !== "branch" &&
        found.kind !== "remote" &&
        found.kind !== "stash" &&
        found.kind !== "tag")
    )
      return;
    refMenu = { name, kind: found.kind, x: event.clientX, y: event.clientY };
  }

  /** Ouvre le menu d'un worktree (section Worktrees, étiquette d'une HEAD détachée) : « Open worktree », « Delete worktree ». */
  function openWorktreeMenu(path: string, event: MouseEvent) {
    event.preventDefault();
    const name = worktrees().find((w) => w.path === path)?.name;
    if (name !== undefined)
      refMenu = { name, kind: "worktree", path, x: event.clientX, y: event.clientY };
  }

  /** Worktree du menu ouvert, ou celui qui occupe sa branche. */
  const menuWorktree = $derived.by(() => {
    const menu = refMenu as RefMenuTarget | null;
    if (menu?.kind === "worktree") return worktrees().find((w) => w.path === menu.path) ?? null;
    return menu?.kind === "branch" || menu?.kind === "remote" ? occupant(menu.name) : null;
  });

  // Le worktree du menu a été retiré au terminal : plus rien à proposer.
  $effect(() => {
    if (refMenu?.kind === "worktree" && menuWorktree === null) refMenu = null;
  });

  /** Confirmation de « Delete worktree », figée à l'ouverture, avec le dépôt concerné. */
  let worktreeDialog: { path: string; plan: DeleteWorktreePlanView; busy: boolean } | null =
    $state.raw(null);

  /**
   * « Delete worktree » : ce qui sera perdu est lu d'abord (lecture seule), et la confirmation est toujours demandée.
   * L'identité n'y entre pas : aucun commit n'est créé ni poussé.
   */
  async function askDeleteWorktree(worktree: string) {
    const path = openPath;
    if (path === null || checkoutPath !== null || operationBlocked) return;
    checkoutNotice = null;
    try {
      const plan = await commands.planDeleteWorktree(path, worktree);
      if (openPath !== path) return;
      if (plan.status === "ok") worktreeDialog = { path, plan: plan.data, busy: false };
      else if (!(await goneAfterReread(path))) emitGitError(plan.error);
    } catch {
      // Lecture impossible : rien n'est supprimé.
    }
  }

  /**
   * « Delete worktree » confirmé, sous la même garde que le checkout : le worktree, puis sa branche si la case est cochée.
   * Un refus de Git est un `Toast` d'erreur et le dépôt est relu : Git a pu supprimer une partie du dossier.
   */
  async function deleteWorktree(withBranch: boolean) {
    const asked = worktreeDialog;
    if (asked === null || asked.busy || checkoutPath !== null || asked.path !== openPath) return;
    const { path, plan } = asked;
    worktreeDialog = { ...asked, busy: true };
    checkoutPath = path;
    try {
      await runFetchNow(path, async () => {
        const result = await commands.deleteWorktree(
          path,
          plan.path,
          plan.branch ?? null,
          withBranch,
        );
        if (result.status !== "ok") {
          emitGitError(result.error);
          if (openPath === path) await refreshRepository(path);
          return;
        }
        const { repository, branchError } = result.data;
        if (branchError) emitGitError(branchError);
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        // Une relecture lancée pendant la suppression montrerait encore le worktree.
        repositorySeq++;
        screen = {
          screen: "history",
          repository: {
            ...repository,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      checkoutPath = null;
      worktreeDialog = null;
    }
  }

  /** Confirmation du Drop d'un stash, avec le dépôt concerné. */
  let dropDialog: {
    path: string;
    name: string;
    summary: string;
    busy: boolean;
  } | null = $state(null);

  /**
   * Stash, Pop ou Apply : sous la même garde que le checkout (jamais en même temps qu'un fetch du même dépôt, un
   * seul geste à la fois). Le dépôt relu et l'arbre rendus par le cœur remplacent l'affichage ; un conflit de Pop ou
   * d'Apply n'est pas un refus : le stash reste, les fichiers en conflit sont dans l'arbre. Rejette avec le message
   * de Git si refusé.
   */
  async function runStash(run: (path: string) => ReturnType<typeof commands.stashChanges>) {
    const path = openPath;
    if (path === null || screen?.screen !== "history") return;
    if (checkoutPath !== null || operationBlocked) throw "Operation in progress.";
    checkoutNotice = null;
    checkoutPath = path;
    try {
      await runFetchNow(path, async () => applyCommitted(path, await run(path)));
    } finally {
      checkoutPath = null;
    }
  }

  /**
   * `runStash` d'un geste de stash (Stash, Pop, Apply, Drop) : un refus, y compris « Operation in progress. », est un
   * `Toast` d'erreur (une ligne, « Details » si Git a produit une sortie), puis le rejet continue pour l'appelant.
   * Un succès n'émet rien.
   */
  async function runStashGesture(
    run: (path: string) => ReturnType<typeof commands.stashChanges>,
    fallback: string,
  ) {
    try {
      await runStash(run);
    } catch (e) {
      emitGitError(typeof e === "string" ? e : fallback);
      throw e;
    }
  }

  const stashStart = (message: string | null) =>
    runStashGesture((path) => commands.stashChanges(path, message), "The stash failed.");
  /**
   * Pop (`name` : `stash@{n}`, sinon le dernier) ou Apply. Un conflit n'est pas un refus : le stash reste et
   * `ConflictResolver` s'ouvre avec Abort et Done.
   */
  async function restoreStash(kind: "pop" | "apply", name: string | null) {
    const path = openPath;
    if (path === null) return;
    const stash = name ?? "stash@{0}";
    let conflicted = false;
    await runStashGesture(
      async (p) => {
        const result = await (kind === "pop"
          ? commands.popStash(p, name)
          : commands.applyStash(p, stash));
        conflicted =
          result.status === "ok" &&
          result.data.tree.unstaged.some((f) => f.status === "conflicted");
        return result;
      },
      kind === "pop" ? "The pop failed." : "The apply failed.",
    );
    if (conflicted) startStashConflict(path, stash, kind);
  }

  const popStash = (name: string | null) => restoreStash("pop", name);

  /** Apply ou Pop du clic droit : un refus est déjà un `Toast` d'erreur (`runStashGesture`), rien d'autre à montrer. */
  async function stashFromMenu(act: () => Promise<void>) {
    try {
      await act();
    } catch {
      // Refus déjà émis en `Toast`.
    }
  }

  /**
   * Reset Soft ou Mixed de la branche courante sur le commit désigné par le menu (un commit, ou la ref d'une
   * branche ou d'une `origin/…`), sans dialogue. Même garde que le stash ; le dépôt et l'arbre relus remplacent
   * l'affichage, un refus est un `Toast` d'erreur (S-85). Aucun contrôle d'identité : pas de commit créé.
   */
  async function resetFromMenu(menu: RefMenuTarget, mode: ResetModeView | "hard") {
    const path = openPath;
    if (path === null || screen?.screen !== "history") return;
    const target =
      menu.kind === "commit"
        ? menu.commit
        : screen.repository.refs.find((r) => r.name === menu.name)?.target;
    if (target === undefined) return;
    const branch = screen.repository.refs.find((r) => r.kind === "branch" && r.current)?.name;
    try {
      if (mode === "hard") {
        if (branch === undefined) return;
        if (checkoutPath !== null || operationBlocked) throw "Operation in progress.";
        // Aperçu en lecture seule : rien n'est modifié avant la confirmation.
        const preview = await commands.previewResetHard(path, target);
        if (openPath !== path) return;
        if (preview.status !== "ok") {
          if (await goneAfterReread(path)) return;
          throw preview.error;
        }
        resetHardDialog = {
          path,
          branch,
          target,
          commits: preview.data.commits,
          files: preview.data.files,
          busy: false,
          error: null,
        };
        return;
      }
      await runStash((p) => commands.resetBranch(p, target, mode));
    } catch (e) {
      emitGitError(typeof e === "string" ? e : "The reset failed.");
    }
  }

  /**
   * Cherry-pick ou Revert du commit désigné (SHA complet, ou ref `origin/…` : le commit vers lequel elle pointe),
   * sans dialogue. Même garde que le stash ; le dépôt et l'arbre relus remplacent l'affichage, sans changer
   * d'écran ; un refus (identité, rien à appliquer, modifications non commitées, erreur de Git) est un `Toast` d'erreur
   * (S-85). Un conflit n'est pas un
   * refus : l'opération reste en cours et `ConflictResolver` s'ouvre.
   */
  async function pickFromTarget(commit: string, revert: boolean) {
    const path = openPath;
    if (path === null || screen?.screen !== "history") return;
    if (refuseIdentity()) return;
    let stopped = false;
    try {
      await runStash(async (p) => {
        const result = await (revert ? commands.revert(p, commit) : commands.cherryPick(p, commit));
        stopped = result.status === "ok" && result.data.conflict;
        return result;
      });
      if (stopped) await syncOperation(path, true);
    } catch (e) {
      emitGitError(typeof e === "string" ? e : "The action failed.");
    }
  }

  function pickFromMenu(menu: RefMenuTarget, revert: boolean) {
    const commit =
      menu.kind === "commit"
        ? menu.commit
        : screen?.screen === "history"
          ? screen.repository.refs.find((r) => r.name === menu.name)?.target
          : undefined;
    if (commit !== undefined) void pickFromTarget(commit, revert);
  }

  /** Confirmation d'un Hard reset (pertes listées), avec le dépôt concerné. */
  let resetHardDialog: {
    path: string;
    branch: string;
    target: string;
    commits: LostCommitView[];
    files: FileChangeView[];
    busy: boolean;
    error: string | null;
  } | null = $state(null);

  /** Hard reset confirmé : même garde que le stash, le dépôt relu remplace l'affichage ; un refus reste dans le dialogue. */
  async function resetHard() {
    const asked = resetHardDialog;
    if (asked === null || asked.busy || asked.path !== openPath) return;
    resetHardDialog = { ...asked, busy: true, error: null };
    try {
      await runStash((p) => commands.resetHard(p, asked.target));
      resetHardDialog = null;
    } catch (e) {
      resetHardDialog = {
        ...asked,
        busy: false,
        error: (typeof e === "string" ? e : "The reset failed.").split("\n")[0],
      };
    }
  }

  function askDropStash(name: string) {
    if (screen?.screen !== "history") return;
    const target = screen.repository.refs.find(
      (r) => r.kind === "stash" && r.name === name,
    )?.target;
    const summary = screen.repository.commits.find((c) => c.id === target)?.summary ?? "";
    dropDialog = { path: screen.repository.path, name, summary, busy: false };
  }

  async function dropStash() {
    const asked = dropDialog;
    if (asked === null || asked.busy || asked.path !== openPath) return;
    dropDialog = { ...asked, busy: true };
    try {
      await runStashGesture((path) => commands.dropStash(path, asked.name), "The drop failed.");
    } catch {
      // Refus : le `Toast` d'erreur est déjà émis, le dialogue se ferme comme après un succès.
    }
    dropDialog = null;
  }

  /**
   * Checkout d'une branche locale ou d'une `origin/…` (double-clic, sélecteur de `Toolbar`, `RefContextMenu`), sous
   * la même garde que le fetch (jamais en même temps qu'un fetch du même dépôt), un seul à la fois. Le dépôt relu
   * remplace l'affichage (profil et écart gardés) et l'arbre de travail est relu. Une locale de même nom sur un
   * autre commit que l'`origin/…` y est remise, sans confirmation. Un refus de Git laisse l'affichage tel quel et affiche
   * son message d'une ligne. Aucun geste ne détache HEAD. Une branche occupée par un autre worktree (ou une `origin/…`
   * dont la locale l'est) ouvre ce worktree, sans déplacer la branche.
   */
  async function checkout(name: string) {
    const occupied = occupant(name);
    if (occupied !== null) {
      await openWorktree(occupied.path);
      return;
    }
    const path = openPath;
    if (path === null || checkoutPath !== null || operationBlocked || screen?.screen !== "history")
      return;
    const target = screen.repository.refs.find((r) => r.name === name);
    if (target?.kind !== "branch" && target?.kind !== "remote") return;
    checkoutNotice = null;
    checkoutPath = path;
    checkoutStarts += 1;
    try {
      await runFetchNow(path, async () => {
        const result = await commands.checkoutRepository(path, name);
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        if (result.status !== "ok") {
          emitGitError(result.error);
          return;
        }
        screen = {
          screen: "history",
          repository: {
            ...result.data,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
        const tree = await commands.getWorkingTree(path);
        if (tree.status === "ok" && openPath === path) workingTree = tree.data;
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      checkoutPath = null;
    }
  }

  /** Saisie en ligne du nom d'une branche à créer (Branch, « Create branch here »), liée à `History`. */
  let branchInput: BranchInput | null = $state(null);

  /**
   * Plage lue à l'ouverture du menu d'un commit : sa présence dit que le commit est un ancêtre de la branche courante
   * (ou son sommet), et « Interactive rebase from here » l'ouvre sans nouvelle lecture. Lecture seule.
   */
  let menuPlan: { path: string; commit: string; plan: RebasePlanView } | null = $state.raw(null);
  /** `InteractiveRebase` ouvert par-dessus `History` qui reste monté dessous (inerte). */
  let rebase: {
    path: string;
    plan: RebasePlanView;
    /** Commits de la plage déjà poussés sur la branche distante suivie (alerte), lus à l'ouverture. */
    pushed: PushedRangeView | null;
  } | null = $state.raw(null);
  const rebaseShown = $derived.by(() => rebase !== null && rebase.path === openPath);
  /** Un écran plein couvre `History`, qui reste monté dessous. */
  const covered = $derived(resolverShown || rebaseShown || paletteSettingsOpen);
  const menuOnCurrentBranch = $derived.by(
    () =>
      refMenu?.kind === "commit" &&
      menuPlan !== null &&
      menuPlan.commit === refMenu.commit &&
      menuPlan.path === openPath,
  );

  async function readMenuPlan(path: string, commit: string) {
    try {
      const result = await commands.readRebasePlan(path, commit);
      if (result.status === "ok" && path === openPath)
        menuPlan = { path, commit, plan: result.data };
    } catch {
      // Sans plage lue, le menu n'a pas l'entrée.
    }
  }

  function openInteractiveRebase(commit: string) {
    if (operationBlocked) return;
    if (refuseIdentity()) return;
    if (menuPlan !== null && menuPlan.commit === commit && menuPlan.path === openPath) {
      const { path, plan } = menuPlan;
      // Une plage avec un merge est refusée au choix, `InteractiveRebase` ne s'ouvre pas (le cœur refuse aussi).
      if (plan.merge) {
        emit({
          variant: "error",
          text: `Range contains a merge commit (${plan.merge}). Choose a later starting commit.`,
        });
        return;
      }
      rebase = { path, plan, pushed: null };
      void readPushed(path, plan);
    }
  }

  /** Alerte « déjà poussé » : lecture seule de la plage ouverte ; sans lecture, aucune alerte. */
  async function readPushed(path: string, plan: RebasePlanView) {
    try {
      const result = await commands.readPushedRange(path, plan.base);
      if (result.status === "ok" && rebase !== null && rebase.plan === plan) {
        rebase = { ...rebase, pushed: result.data };
      }
    } catch {
      // Sans lecture, l'écran n'a pas l'alerte.
    }
  }

  /**
   * Start rebase : lance la composition sans bloquer l'interface. Pendant l'exécution, l'opération est relue de `.git`
   * (bandeau « Rebase in progress », étape « i / n ») et Continue et Abort restent désactivés ; sur un conflit
   * `ConflictResolver` s'ouvre (Continue et Abort s'activent), sinon le dépôt relu remplace l'affichage.
   */
  async function startRebase(entries: TodoEntry[]): Promise<RebaseEnd> {
    const current = rebase;
    if (current === null || operationBusy || current.path !== openPath) {
      throw "Operation in progress.";
    }
    // L'identité passe avant tout autre refus : un seul `Toast`, le rebase n'est pas lancé.
    if (refuseIdentity()) return { refused: true };
    const { path, plan } = current;
    operationBusy = true;
    rebaseRunning = true;
    const poll = setInterval(() => void syncOperation(path), 200);
    try {
      const result = await commands.startInteractiveRebase(path, plan.base, plan.branch, entries);
      applyCommitted(path, result);
      const conflict = result.status === "ok" && result.data.conflict;
      clearInterval(poll);
      if (conflict) {
        rebase = null;
        await syncOperation(path, true);
        return { conflict: true };
      }
      await syncOperation(path);
      // « m » de « n → m commits » : relu de la branche réécrite, pas de l'aperçu.
      // Le rebase a eu lieu : une longueur illisible n'est pas un refus, l'écran repasse sur le nombre composé.
      const planned = entries.filter(
        (e) => e.action !== "drop" && e.action !== "squash" && e.action !== "fixup",
      ).length;
      let produced = planned;
      try {
        const length = await commands.readRangeLength(path, plan.base);
        if (length.status === "ok") produced = length.data;
      } catch {
        // Sans lecture, le nombre composé reste.
      }
      return { conflict: false, produced };
    } catch (e) {
      // Refus d'Octogit (modifications non commitées) ou de Git : un `Toast`, rien dans l'écran, aucun `Toast` de succès.
      clearInterval(poll);
      emitGitError(typeof e === "string" ? e : "The rebase failed.");
      return { refused: true };
    } finally {
      clearInterval(poll);
      operationBusy = false;
      rebaseRunning = false;
    }
  }

  /** Menu d'un commit du graphe (clic droit, touche menu, Maj+F10) : « Create branch here ». */
  function openCommitMenu(commit: string, event: MouseEvent) {
    event.preventDefault();
    if (screen?.screen !== "history") return;
    // Le nœud d'un stash a le menu du stash, pas celui d'un commit.
    const stash = screen.repository.refs.find((r) => r.kind === "stash" && r.target === commit);
    if (stash) {
      refMenu = { name: stash.name, kind: "stash", x: event.clientX, y: event.clientY };
      return;
    }
    refMenu = {
      name: commit.slice(0, 7),
      kind: "commit",
      commit,
      x: event.clientX,
      y: event.clientY,
    };
    menuPlan = null;
    if (openPath !== null) void readMenuPlan(openPath, commit);
  }

  /** Verdict de Git sur le nom tapé ; une lecture impossible n'empêche rien (la création dira son refus). */
  async function checkBranchName(name: string): Promise<BranchNameVerdict> {
    const path = openPath;
    if (path === null) return "valid";
    try {
      const result = await commands.checkBranchName(path, name);
      return result.status === "ok" ? result.data : "valid";
    } catch {
      return "valid";
    }
  }

  /**
   * Crée la branche `name` sur `commit` et la rend courante, sous la même garde que le checkout (jamais en même
   * temps qu'un fetch du même dépôt, un seul geste à la fois). Le dépôt relu remplace l'affichage (profil et écart
   * gardés), l'arbre de travail est relu. Un refus laisse l'affichage tel quel et montre un message d'une ligne.
   */
  async function createBranch(name: string, commit: string) {
    const path = openPath;
    if (path === null || checkoutPath !== null || operationBlocked || screen?.screen !== "history")
      return;
    checkoutNotice = null;
    checkoutPath = path;
    checkoutStarts += 1;
    try {
      await runFetchNow(path, async () => {
        const result = await commands.createBranchRepository(path, name, commit);
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        if (result.status !== "ok") {
          emitGitError(result.error);
          return;
        }
        screen = {
          screen: "history",
          repository: {
            ...result.data,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
        const tree = await commands.getWorkingTree(path);
        if (tree.status === "ok" && openPath === path) workingTree = tree.data;
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      checkoutPath = null;
    }
  }

  /**
   * Écriture sur les branches (renommer, supprimer) sous la même garde que le checkout : jamais en même temps qu'un
   * fetch du même dépôt, un seul geste à la fois. Le dépôt relu remplace l'affichage (profil et écart gardés),
   * l'arbre de travail est relu ; un refus ne change rien au dépôt et montre un message d'une ligne, sauf si
   * `gone` rend `true` : ce que le geste visait a déjà disparu.
   */
  async function writeBranches(
    write: (path: string) => ReturnType<typeof commands.renameBranchRepository>,
    toast = true,
    gone: (path: string) => Promise<boolean> = async () => false,
  ) {
    const path = openPath;
    if (path === null || checkoutPath !== null || screen?.screen !== "history") return;
    checkoutNotice = null;
    checkoutPath = path;
    try {
      await runFetchNow(path, async () => {
        const result = await write(path);
        if (screen?.screen !== "history" || screen.repository.path !== path) return;
        if (result.status !== "ok") {
          if (await gone(path)) return;
          if (toast) emitGitError(result.error);
          else checkoutNotice = { path, text: result.error };
          return;
        }
        screen = {
          screen: "history",
          repository: {
            ...result.data,
            profile: screen.repository.profile,
            mismatch: screen.repository.mismatch,
          } satisfies RepositoryView,
        };
        const tree = await commands.getWorkingTree(path);
        if (tree.status === "ok" && openPath === path) workingTree = tree.data;
      });
    } catch {
      // Échec inattendu : l'affichage garde l'état d'avant.
    } finally {
      checkoutPath = null;
    }
  }

  /** Rename : la branche locale `from` devient `to` (lien de suivi gardé, `origin/…` intacte, la courante reste courante). */
  const renameBranch = async (from: string, to: string) => {
    if (!operationBlocked)
      await writeBranches((path) => commands.renameBranchRepository(path, from, to));
  };

  /** Confirmation de « Delete local » d'une branche non fusionnée dans la courante, avec le dépôt concerné. */
  let deleteConfirm: (DeleteConfirm & { path: string }) | null = $state(null);

  const deleteBranch = async (name: string) => {
    if (!operationBlocked)
      await writeBranches(
        (path) => commands.deleteBranchRepository(path, name),
        true,
        (path) => branchGoneAfterReread(path, name),
      );
  };

  /**
   * « Delete local » : le plan est lu d'abord (lecture seule). Fusionnée dans la courante : supprimée sans
   * confirmation ; sinon la confirmation nomme ce qui serait perdu et rien n'est écrit avant d'être confirmée.
   * Déjà supprimée hors d'Octogit : elle disparaît de l'affichage, sans `Toast`.
   */
  async function askDeleteBranch(name: string) {
    const path = openPath;
    if (path === null || checkoutPath !== null || operationBlocked || screen?.screen !== "history")
      return;
    checkoutNotice = null;
    try {
      const plan = await commands.planDeleteBranch(path, name);
      if (openPath !== path) return;
      if (plan.status !== "ok") {
        if (!(await branchGoneAfterReread(path, name))) emitGitError(plan.error);
        return;
      }
      if (plan.data.kind === "direct") {
        await deleteBranch(name);
        return;
      }
      const { branch, current, unmerged, mergedInto } = plan.data;
      deleteConfirm = { path, branch, current, unmerged, mergedInto };
    } catch {
      // Lecture impossible : rien n'est supprimé.
    }
  }

  /** « Delete local » de la confirmation : la branche est supprimée. */
  function confirmDeleteBranch() {
    const pending = deleteConfirm;
    deleteConfirm = null;
    if (pending !== null && pending.path === openPath) void deleteBranch(pending.branch);
  }

  /** Saisie en ligne du nom et du message d'un tag à créer (« Create tag »), liée à `History`. */
  let tagInput: { commit: string } | null = $state(null);

  /** Verdict de Git sur le nom de tag tapé ; une lecture impossible n'empêche rien (la création dira son refus). */
  async function checkTagName(name: string): Promise<TagNameVerdict> {
    const path = openPath;
    if (path === null) return "valid";
    try {
      const result = await commands.checkTagName(path, name);
      return result.status === "ok" ? result.data : "valid";
    } catch {
      return "valid";
    }
  }

  /** Create tag : tag simple, annoté si `message` n'est pas vide ; même garde que la création de branche. */
  const createTag = (name: string, commit: string, message: string) =>
    writeBranches(
      (path) =>
        commands.createTagRepository(path, name, commit, message.trim() === "" ? null : message),
      false,
    );

  /** Push tag : pousse le tag vers `origin` (jamais de force) ; l'identité non conforme est refusée comme Push. */
  const pushTag = (name: string) =>
    writeBranches(async (path) => {
      const result = await commands.pushTagRepository(path, name);
      // L'échec de Push tag reste un message près du bouton : seul son texte compte ici.
      return result.status === "ok" ? result : { status: "error", error: result.error.message };
    }, false);

  /** Confirmation de Delete tag : le tag, s'il est sur `origin`, et le dépôt concerné. */
  let tagDeleteConfirm: (TagDeleteConfirm & { path: string }) | null = $state(null);

  /**
   * Delete tag : « sur `origin` ou non » est lu d'abord (réseau, lecture seule). Si `origin` ne répond pas, la
   * confirmation ne s'ouvre pas : message d'une ligne, rien supprimé. Un tag poussé sous une identité non conforme
   * est refusé avec la raison de Push ; le garde Rust refuse de toute façon.
   */
  async function askDeleteTag(name: string) {
    const path = openPath;
    if (path === null || checkoutPath !== null || screen?.screen !== "history") return;
    checkoutNotice = null;
    try {
      const onOrigin = await commands.tagOnOrigin(path, name);
      if (openPath !== path) return;
      if (onOrigin.status !== "ok") {
        checkoutNotice = { path, text: onOrigin.error };
        return;
      }
      if (onOrigin.data && pushTagBlocked !== null) {
        checkoutNotice = { path, text: pushTagBlocked };
        return;
      }
      tagDeleteConfirm = { path, name, onOrigin: onOrigin.data };
    } catch {
      // Lecture impossible : rien n'est supprimé.
    }
  }

  /** « Delete tag » de la confirmation : le tag est supprimé sur `origin` s'il y est, puis en local. */
  function confirmDeleteTag() {
    const pending = tagDeleteConfirm;
    tagDeleteConfirm = null;
    if (pending !== null && pending.path === openPath) {
      void writeBranches((path) => commands.deleteTagRepository(path, pending.name), false);
    }
  }

  /** Confirmation de « Delete from origin » : la branche (sans `origin/`), les locales qui la suivent, le dépôt concerné. */
  let remoteDeleteConfirm: (RemoteDeleteConfirm & { path: string }) | null = $state(null);

  /** Pourquoi Push tag et Delete tag (d'un tag sur `origin`) sont refusés : la raison de Push (identité non conforme ou « No profile »). */
  const pushTagBlocked = $derived.by(() => {
    const mismatch = blocked as MismatchView | null;
    const current = screen as LaunchState | null;
    if (mismatch) return `Identity does not match profile ${mismatch.profileName}.`;
    return current?.screen === "history" && !current.repository.profile ? "No profile." : null;
  });

  /**
   * « Delete from origin » : la confirmation est toujours demandée ; les locales qui suivent la branche sont lues
   * d'abord (lecture seule), rien n'est écrit avant d'être confirmée. Le garde Rust refuse de toute façon.
   */
  async function askDeleteRemoteBranch(branch: string) {
    const path = openPath;
    if (path === null || checkoutPath !== null || screen?.screen !== "history") return;
    if (operationBlocked) return;
    // Aucune confirmation : l'identité refusée est un `Toast` d'erreur, rien ne change sur `origin`.
    if (refuseIdentity()) return;
    checkoutNotice = null;
    try {
      const plan = await commands.planDeleteRemoteBranch(path, branch);
      if (openPath !== path) return;
      if (plan.status !== "ok") {
        if (!(await goneAfterReread(path))) emitGitError(plan.error);
        return;
      }
      remoteDeleteConfirm = { path, branch, locals: plan.data };
    } catch {
      // Lecture impossible : rien n'est supprimé.
    }
  }

  /** « Delete from origin » de la confirmation : la branche est supprimée sur `origin`. */
  function confirmDeleteRemoteBranch() {
    const pending = remoteDeleteConfirm;
    remoteDeleteConfirm = null;
    if (pending !== null && pending.path === openPath) {
      void writeBranches((path) => commands.deleteRemoteBranchRepository(path, pending.branch));
    }
  }

  /** Panneau `BranchSidebar` replié en bande d'icônes, global : lu au lancement, écrit au clic. */
  let panelCollapsed = $state(false);

  async function togglePanel(collapsed: boolean) {
    panelCollapsed = collapsed;
    await commands.setPanelCollapsed(collapsed);
  }

  async function toggleFolder(key: string, collapsed: boolean) {
    if (openPath !== null) await commands.setFolderCollapsed(openPath, key, collapsed);
  }

  onMount(async () => {
    const found = await commands.checkDataVersion();
    dataError = found;
    dataChecked = true;
    if (found !== null) return;
    theme = await commands.getTheme();
    await applyWindowTheme(theme);
    systemDark = await systemIsDark();
    customPalettes = readable(await commands.listCustomPalettes());
    palettes = usable(await commands.getPalettes(), customPalettes);
    halo = await commands.getHalo();
    recent = await commands.listRecentRepositories();
    hiddenColumns = await commands.getHiddenColumns();
    columnWidths = widthsFromList(await commands.getColumnWidths());
    sectionLayout = await commands.getSectionLayout();
    panelCollapsed = await commands.getPanelCollapsed();
    syncAction = await commands.getSyncAction();
    diffLayout = await commands.getDiffLayout();
    profiles = await commands.listProfiles();
    screen = await commands.getLaunchState();
  });

  /** `IdentityMismatch` fermé par Cancel ou Échap pour le dépôt ouvert ; réarmé à chaque ouverture. */
  let mismatchHidden = $state(false);
  /** Nouveau profil pré-rempli par « Import local config into Octogit… » ; `ProfileSettings` s'ouvre dessus. */
  let importDraft: ProfileView | null = $state(null);

  const mismatch = $derived.by(() => {
    const current = screen as LaunchState | null;
    if (settingsOpen || paletteSettingsOpen || mismatchHidden || current?.screen !== "history")
      return null;
    return current.repository.mismatch;
  });

  /** Remplace badge et écart du dépôt ouvert, le reste (graphe, refs) est gardé. */
  function updateAttachment(profile: RepositoryView["profile"]) {
    if (screen?.screen !== "history") return;
    screen = {
      screen: "history",
      repository: { ...screen.repository, profile, mismatch: null },
    };
  }

  /** Un choix manuel de profil est mémorisé pour le dépôt ouvert (« Reset to rules » actif), relu à chaque ouverture. */
  let manualProfile = $state(false);
  $effect(() => {
    const path = openPath;
    void openCount;
    manualProfile = false;
    if (path === null) return;
    let stale = false;
    void commands.hasManualProfile(path).then((manual) => {
      if (!stale) manualProfile = manual;
    });
    return () => {
      stale = true;
    };
  });

  /** Menu de `ProfileBadge` : le rattachement rendu par le cœur remplace badge et écart, `IdentityMismatch` s'ouvre si besoin. */
  async function applyAttachment(
    path: string,
    result: Awaited<ReturnType<typeof commands.resetToRules>>,
  ) {
    if (result.status !== "ok") throw result.error;
    if (openPath !== path || screen?.screen !== "history") return;
    manualProfile = result.data.manual;
    mismatchHidden = false;
    screen = {
      screen: "history",
      repository: {
        ...screen.repository,
        profile: result.data.profile,
        mismatch: result.data.mismatch,
      },
    };
    await refreshIdentity(path);
    recent = await commands.listRecentRepositories();
  }

  async function chooseProfile(id: string) {
    const path = openPath;
    if (path !== null) await applyAttachment(path, await commands.chooseProfile(path, id));
  }

  async function resetToRules() {
    const path = openPath;
    if (path !== null) await applyAttachment(path, await commands.resetToRules(path));
  }

  async function overwriteIdentity() {
    if (screen?.screen !== "history") return;
    const result = await commands.overwriteIdentity(screen.repository.path);
    if (result.status !== "ok") throw result.error;
    // Les valeurs du profil sont écrites : le badge redevient conforme.
    const profile = screen.repository.profile;
    updateAttachment(profile && { ...profile, conform: true });
  }

  async function importLocalConfig() {
    if (screen?.screen !== "history") return;
    const result = await commands.importLocalConfig(screen.repository.path);
    if (result.status !== "ok") throw result.error;
    importDraft = result.data;
    settingsOpen = true;
  }

  function closeSettings() {
    settingsOpen = false;
    importDraft = null;
  }

  async function saveProfile(
    profile: ProfileView,
  ): Promise<ProfileView & { notUpdated: string[]; failed: { path: string; message: string }[] }> {
    const importing = importDraft !== null && profile.id === "";
    const importPath = openPath;
    const creatingFromClone = cloneDialog?.draft != null && profile.id === "";
    const result = await commands.saveProfile(profile);
    if (result.status !== "ok") throw result.error;
    profiles = await commands.listProfiles();
    // Les dépôts récents ont pu être réécrits : leur badge est relu.
    recent = await commands.listRecentRepositories();
    if (creatingFromClone && cloneDialog !== null) {
      // Retour à `CloneDialog` avec le nouveau profil sélectionné, URL et dossier gardés.
      cloneDialog = {
        ...cloneDialog,
        draft: { ...cloneDialog.draft, profileId: result.data.profile.id },
      };
      closeSettings();
    }
    if (importing && importPath !== null) {
      // Le dépôt est rattaché à ce profil à la main (ses valeurs sont écrites dans son `.git/config` comme par Overwrite), puis on y revient.
      const attached = await commands.attachRepository(importPath, result.data.profile.id);
      if (attached.status !== "ok") throw attached.error;
      updateAttachment(attached.data);
      manualProfile = true;
      closeSettings();
    }
    return {
      ...result.data.profile,
      notUpdated: result.data.notUpdated,
      failed: result.data.failed,
    };
  }

  async function listProfileRepositories(id: string): Promise<string[]> {
    return commands.listProfileRepositories(id);
  }

  async function deleteProfile(id: string) {
    const result = await commands.deleteProfile(id);
    if (result.status !== "ok") throw result.error;
    profiles = result.data;
    recent = await commands.listRecentRepositories();
    // Le dépôt ouvert, rattaché à ce profil, passe en « No profile » ; son `.git/config` n'a pas bougé.
    if (screen?.screen === "history" && screen.repository.profile?.id === id)
      updateAttachment(null);
  }

  async function moveProfile(id: string, delta: number) {
    const result = await commands.moveProfile(id, delta);
    if (result.status === "ok") profiles = result.data;
  }

  async function hideColumns(columns: Column[]) {
    hiddenColumns = columns;
    await commands.setHiddenColumns(columns);
  }

  /** Fin d'un réglage d'une largeur de colonne : mémorisée globalement (un échec d'écriture est ignoré). */
  async function setColumnWidths(widths: ColumnWidths) {
    columnWidths = widths;
    await commands.setColumnWidths(widthsToList(widths));
  }

  async function loadDetail(id: string) {
    if (screen?.screen !== "history") throw "No repository is open.";
    const path = screen.repository.path;
    const result = await commands.getCommitDetail(path, id);
    if (result.status === "ok") return result.data;
    // Worktree disparu : `History` montre déjà un autre dépôt quand l'échec lui arrive, et l'ignore.
    await goneAfterReread(path);
    throw result.error;
  }

  async function searchMessages(query: string) {
    if (screen?.screen !== "history") throw "No repository is open.";
    const result = await commands.searchCommitMessages(screen.repository.path, query);
    if (result.status === "ok") return result.data;
    throw result.error;
  }

  /** Mise en page du graphe avec la lane de la courante réservée pour la ligne WIP ; `null` si elle ne peut être lue. */
  async function loadGraph(wip: boolean) {
    if (screen?.screen !== "history") return null;
    try {
      const result = await commands.getGraph(screen.repository.path, wip);
      return result.status === "ok" ? result.data : null;
    } catch {
      return null;
    }
  }

  async function show(repository: RepositoryView, { keepSettings = false } = {}) {
    openSeq++;
    repositorySeq++;
    error = null;
    diff = null;
    if (!keepSettings) {
      settingsOpen = false;
      importDraft = null;
    }
    mismatchHidden = false;
    openCount++;
    emptyProfile = null;
    screen = { screen: "history", repository: repository satisfies RepositoryView };
    recent = await commands.listRecentRepositories();
  }

  /** Refus d'ouvrir : « introuvable » mène à son état (Locate…, Remove from recent), un dossier non Git garde son message. */
  function refuse(failure: OpenError) {
    if (failure.kind === "repositoryNotFound") {
      error = null;
      settingsOpen = false;
      screen = { screen: "repositoryNotFound", path: failure.path };
    } else {
      error = `${failure.name} is not a Git repository.`;
    }
  }

  async function open(path: string) {
    if (operationBlocked) return;
    const seq = ++openSeq;
    const result = await commands.openRepository(path);
    // Un autre dépôt demandé pendant la lecture : cette réponse arrivée en retard est ignorée.
    if (seq !== openSeq) return;
    if (result.status === "ok") {
      await show(result.data);
    } else {
      refuse(result.error);
    }
  }

  /**
   * Sélecteur de profil de `RepoPicker` : ouvre sans confirmation le dernier dépôt présent du profil (`null` :
   * sans profil), un dépôt introuvable est sauté sans message ; s'ils manquent tous, retour à `Welcome`.
   */
  async function switchProfile(profileId: string | null) {
    if (operationBlocked) return;
    const candidates = recent.filter((r) => (r.profile?.id ?? null) === profileId);
    const seq = ++openSeq;
    for (const candidate of candidates) {
      const result = await commands.openRepository(candidate.path);
      if (seq !== openSeq) return;
      if (result.status === "ok") {
        await show(result.data);
        return;
      }
      if (result.error.kind !== "repositoryNotFound") {
        refuse(result.error);
        return;
      }
    }
    error = null;
    settingsOpen = false;
    emptyProfile = {
      id: profileId,
      name: profiles.find((p) => p.id === profileId)?.name ?? candidates[0]?.profile?.name ?? "",
    };
    screen = { screen: "welcome" };
  }

  /** Profil choisi sans dépôt ouvrable : `Welcome` affiche « No repositories for <profil> » (`id` `null` : sans profil). */
  let emptyProfile: { id: string | null; name: string } | null = $state(null);

  /** Locate… : le dossier où le dépôt a été déplacé ; le rattachement manuel et les états suivent le dépôt. */
  async function locate(old: string) {
    const picked = await commands.chooseFolder();
    if (picked === null) return;
    const result = await commands.locateRepository(old, picked);
    if (result.status === "ok") {
      await show(result.data);
    } else if (result.error.kind === "notARepository") {
      // L'état « introuvable » est gardé, rien n'est écrit.
      error = `${result.error.name} is not a Git repository.`;
    } else {
      refuse(result.error);
    }
  }

  /** Remove from recent : l'entrée disparaît de Recent, aucun fichier n'est supprimé ; `Welcome` revient à son état normal. */
  async function removeRecent(path: string) {
    const result = await commands.removeRecentRepository(path);
    if (result.status !== "ok") return;
    error = null;
    recent = await commands.listRecentRepositories();
    emptyProfile = null;
    screen = { screen: "welcome" };
  }

  /** `CloneDialog` ouvert (par Clone… de `Welcome` ou de `RepoPicker`, ou ⌘⇧C), avec son état de clone. */
  let cloneDialog: {
    lastParent: string | null;
    busy: boolean;
    error: string | null;
    /** Destination non vide : message d'une ligne (pas de « Clone failed: »). */
    refusal: string | null;
    /** Objets reçus et total du clone en cours. */
    progress: CloneProgress | null;
    /** URL, dossier (et profil) à rendre au dialogue qui revient de `ProfileSettings` (« Create profile… »). */
    draft: { profileId?: string; url?: string; folder?: string } | null;
  } | null = $state(null);

  /** `profileId` : profil pré-choisi de l'état « profil sans dépôt » de `Welcome` ; sinon aucun profil sélectionné. */
  async function openClone(profileId?: string) {
    if (cloneDialog !== null || settingsOpen) return;
    profiles = await commands.listProfiles();
    cloneDialog = {
      lastParent: await commands.getLastCloneParent(),
      busy: false,
      error: null,
      refusal: null,
      progress: null,
      draft: typeof profileId === "string" ? { profileId } : null,
    };
  }

  /** « Create profile… » de `CloneDialog` : `ProfileSettings` s'ouvre ; au Save, le dialogue revient avec le nouveau profil. */
  function createProfileFromClone(draft: { url: string; folder: string }) {
    if (cloneDialog === null) return;
    cloneDialog = { ...cloneDialog, draft };
    settingsOpen = true;
  }

  function cloneErrorText(failure: CloneError): string {
    switch (failure.kind) {
      case "failed":
        return failure.output.trim();
      case "httpsNotSupported":
        return "Only github.com URLs can be cloned over HTTPS (converted to SSH).";
      case "destinationNotEmpty":
        return `${failure.path} already exists and is not empty.`;
      case "unknownProfile":
        return "This profile no longer exists.";
      case "cancelled":
        return "The clone was cancelled.";
      case "other":
        return failure.message;
    }
  }

  async function cloneRepository(url: string, folder: string, profileId: string) {
    if (cloneDialog === null) return;
    cloneDialog = { ...cloneDialog, busy: true, error: null, refusal: null, progress: null };
    const result = await commands.cloneRepository(url, folder, profileId);
    if (result.status === "ok") {
      cloneDialog = null;
      await show(result.data);
    } else if (cloneDialog !== null) {
      // Annulé : la destination est revenue à son état d'avant, la saisie revient sans message d'erreur.
      cloneDialog = {
        ...cloneDialog,
        busy: false,
        progress: null,
        // Refusé avant `git` : message d'une ligne sans « Clone failed: » ; annulé : aucun message.
        refusal: result.error.kind === "destinationNotEmpty" ? cloneErrorText(result.error) : null,
        error:
          result.error.kind === "cancelled" || result.error.kind === "destinationNotEmpty"
            ? null
            : cloneErrorText(result.error),
      };
    }
  }

  onMount(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void events.cloneProgress
      .listen((event) => {
        if (cloneDialog?.busy) cloneDialog = { ...cloneDialog, progress: event.payload };
      })
      .then((unlisten) => (gone ? unlisten() : (off = unlisten)));
    return () => {
      gone = true;
      off?.();
    };
  });

  async function chooseFolder() {
    const path = await commands.chooseFolder();
    if (path !== null) await open(path);
  }

  /** Attente de l'installation d'Apple (après « Install Command Line Tools »). */
  let gitWaiting = $state(false);
  /** Message brut du système quand il refuse d'ouvrir l'installation d'Apple, ou `null` (état « installation impossible »). */
  let installRefusal: string | null = $state(null);

  /** Adresse de la page de Git quand son ouverture est refusée (Windows, Linux), ou `null`. */
  let installAddress: string | null = $state(null);

  /**
   * Chaque clic relance la commande du système (installation d'Apple sous macOS, ouverture de la page de Git
   * ailleurs) : un succès passe à l'attente, un refus affiche le message brut et la commande ou l'adresse.
   */
  async function installGit() {
    if (currentOs() === "macos") {
      const result = await commands.installCommandLineTools();
      if (result.status === "ok") {
        installRefusal = null;
        gitWaiting = true;
      } else {
        gitWaiting = false;
        installRefusal = result.error;
      }
      return;
    }
    const result = await commands.openGitInstallPage();
    if (result.status === "ok") {
      installRefusal = null;
      installAddress = null;
      gitWaiting = true;
    } else {
      gitWaiting = false;
      installRefusal = result.error.output;
      installAddress = result.error.address;
    }
  }

  /** « Copy » de l'état refusé : la commande d'Apple (macOS) ou l'adresse de la page de Git. */
  function copyInstallText() {
    void (currentOs() === "macos"
      ? commands.copyInstallCommand()
      : commands.copyGitInstallAddress());
  }

  let rechecking = false;
  /** « Check again » et revérification automatique : la reprise du lancement quand Git répond. */
  async function recheckGit() {
    if (rechecking) return;
    rechecking = true;
    try {
      const next = await commands.recheckGit();
      if (next.screen !== "gitMissing" && screen?.screen === "gitMissing") {
        gitWaiting = false;
        installRefusal = null;
        installAddress = null;
        screen = next;
      }
    } finally {
      rechecking = false;
    }
  }

  function onkeydown(event: KeyboardEvent) {
    // `DataVersionError` : aucun raccourci de l'application (ouvrir, cloner, réglages) n'a d'effet.
    if (dataError !== null) return;
    // `PaletteSettings` : ouvrir, cloner ou régler les profils quitterait l'écran sans demander quoi faire du brouillon.
    if (paletteSettingsOpen) return;
    // Git absent : ⌘O, ⌘⇧C et ⌘, sont sans effet (les gestes d'`Welcome` n'y sont pas affichés).
    const gitMissing = screen?.screen === "gitMissing";
    // Cmd sous macOS, Ctrl sous Windows et Linux.
    if (commandKey(event) && !event.shiftKey && !event.altKey && event.key === ",") {
      event.preventDefault();
      if (screen !== null && !gitMissing) settingsOpen = true;
    } else if (
      commandKey(event) &&
      !event.shiftKey &&
      !event.altKey &&
      event.key.toLowerCase() === "o"
    ) {
      event.preventDefault();
      if (!gitMissing) void chooseFolder();
    } else if (
      commandKey(event) &&
      event.shiftKey &&
      !event.altKey &&
      event.key.toLowerCase() === "c"
    ) {
      event.preventDefault();
      if (screen !== null && !gitMissing) void openClone();
    }
  }
</script>

<svelte:window {onkeydown} />

{#if merging && operation !== null}
  <OperationBanner
    kind={operation.kind}
    other={operation.other}
    receiving={operation.receiving}
    step={operation.step}
    left={operation.left}
    reason={isStashOperation(operation.kind) ? null : continueReason}
    busy={operationBusy}
    bind:height={bannerHeight}
    onresolve={resolverShown || rebaseRunning || paletteSettingsOpen ? undefined : resolveAgain}
    onback={resolverShown ? backToGraph : undefined}
    oncontinue={continueOperation}
    onabort={abortOperation}
  />
{/if}

{#if update !== null && !updateDismissed}
  <UpdateBanner
    version={update.version}
    top={operationBannerOffset}
    bind:height={updateBannerHeight}
    onwhatsnew={() => (changelogOpen = true)}
    onopen={openReleasePage}
    onclose={dismissUpdate}
  />
{/if}

{#if dataError !== null}
  <DataVersionError error={dataError} />
{:else if settingsOpen}
  <ProfileSettings
    {profiles}
    origin={screen?.screen === "history" ? "History" : "Welcome"}
    onsave={saveProfile}
    onmove={moveProfile}
    onlistrepos={listProfileRepositories}
    ondelete={deleteProfile}
    ssh={sshApi}
    initial={importDraft ?? undefined}
    activeId={screen?.screen === "history" ? screen.repository.profile?.id : undefined}
    onclose={closeSettings}
  />
{:else if screen?.screen === "history"}
  <!-- `inert` sous un écran plein : rien de History ne prend le focus, mais son état reste. -->
  <div class="stage" inert={covered}>
    <History
      {covered}
      repository={screen.repository}
      {recent}
      {error}
      {hiddenColumns}
      {columnWidths}
      oncolumnwidth={setColumnWidths}
      {lastFetched}
      {collapsedFolders}
      ontogglefolder={toggleFolder}
      sectionHeights={sectionLayout.heights}
      collapsedSections={sectionLayout.collapsed}
      openId={openCount}
      {graphWidth}
      ongraphwidth={setGraphWidth}
      {panelCollapsed}
      onpaneltoggle={togglePanel}
      onsectionheight={setSectionHeight}
      onsectiontoggle={toggleSection}
      onopen={open}
      onswitchprofile={switchProfile}
      onchoose={chooseFolder}
      onclone={openClone}
      onhidecolumns={hideColumns}
      {loadDetail}
      {searchMessages}
      {loadGraph}
      {workingTree}
      onstageall={() => moveAll(commands.stageAll)}
      onunstageall={() => moveAll(commands.unstageAll)}
      ondiscardall={askDiscardAll}
      oncommit={commit}
      onamendmessage={amendMessage}
      {commitEmail}
      {blocked}
      merging={merging && operation?.kind === "merge"}
      {operationBlocked}
      onfixidentity={fixIdentity}
      {profiles}
      {manualProfile}
      onchooseprofile={chooseProfile}
      onresetprofile={resetToRules}
      oneditprofiles={() => (settingsOpen = true)}
      {syncAction}
      syncing={syncingPath !== null && syncingPath === openPath}
      onsync={sync}
      onsyncaction={chooseSyncAction}
      {theme}
      onthemechange={chooseTheme}
      {palettes}
      onpaletteschange={choosePalettes}
      {customPalettes}
      oneditpalettes={() => (paletteSettingsOpen = true)}
      {halo}
      onhalochange={chooseHalo}
      onreportbug={openReportBug}
      pushing={pushingPath !== null && pushingPath === openPath}
      {fetchOffline}
      pushRemotes={pushRemotes !== null && pushRemotes.path === openPath
        ? pushRemotes.remotes
        : null}
      onpushremote={pushToRemote}
      oncancelpushremote={() => (pushRemotes = null)}
      onpush={push}
      fixingCommits={fixingCommitsPath !== null && fixingCommitsPath === openPath}
      onfixcommits={fixCommitIdentity}
      {pushCheck}
      rewrite={rewritten}
      {forcePhase}
      {forceWarning}
      onforcepush={askForcePush}
      onconfirmforcepush={confirmForcePush}
      oncancelforcepush={cancelForcePush}
      onrefclick={selectRef}
      {selectedRef}
      onrefdblclick={(name) => checkout(name)}
      onrefcontextmenu={openRefMenu}
      onworktreeopen={openWorktree}
      onworktreecontextmenu={openWorktreeMenu}
      oncommitcontextmenu={openCommitMenu}
      bind:branchInput
      {checkBranchName}
      oncreatebranch={createBranch}
      bind:tagInput
      {checkTagName}
      oncreatetag={createTag}
      onrenamebranch={renameBranch}
      oncheckout={(name) => checkout(name)}
      {checkoutStarts}
      checkoutNotice={checkoutNotice !== null && checkoutNotice.path === openPath
        ? checkoutNotice.text
        : null}
      openDiff={diff === null
        ? null
        : { mode: diff.mode, commit: diff.commit, path: diff.files[diff.index].path }}
      onclosediff={() => (diff = null)}
      onopendiff={({ start, ...open }) => (diff = { mode: "commit", ...open, index: start })}
      onopenworking={({ group, files, start }) =>
        (diff = {
          mode: group === "unstaged" ? "work" : "staged",
          commit: "",
          parent: null,
          summary: "",
          files,
          index: start,
        })}
      onfilecontextmenu={openFileMenu}
      onstash={stashStart}
      onpopstash={popStash}
      oncherrypick={(commit) => pickFromTarget(commit, false)}
      onrevert={(commit) => pickFromTarget(commit, true)}
    >
      {#snippet diffView()}
        {#if diff !== null}
          <DiffView
            mode={diff.mode}
            apply={applyChange}
            commit={diff.commit}
            parent={diff.parent}
            summary={diff.summary}
            files={diff.files}
            start={diff.index}
            onindex={(index) => diff !== null && (diff = { ...diff, index })}
            revision={diff.mode === "commit" ? null : workingTree}
            layout={diffLayout}
            onlayout={chooseDiffLayout}
            loadDiff={loadFileDiff}
            onclose={closeDiff}
          />
        {/if}
      {/snippet}
    </History>
  </div>
  {#if resolverShown && operation !== null}
    {@const op = operation}
    <div class="full-layer">
      <!-- Une nouvelle étape de rebase a de nouveaux fichiers : l'écran est relu de zéro. -->
      {#key `${op.kind}:${op.step?.current ?? 0}`}
        <ConflictResolver
          oursLane={op.oursLane}
          theirsLane={op.theirsLane}
          initialSeen={op.seen}
          loadList={async (seen) =>
            unwrap(
              isStashOperation(op.kind)
                ? await commands.listStashConflicts(op.path, op.other, seen)
                : await commands.listConflicts(op.path, op.other, seen),
            )}
          loadFile={async (file) => unwrap(await commands.readConflictFile(op.path, file))}
          resolve={async (file, content, seen) =>
            unwrap(
              isStashOperation(op.kind)
                ? await commands.resolveStashConflictFile(op.path, file, content, op.other, seen)
                : await commands.resolveConflictFile(op.path, file, content, op.other, seen),
            )}
          keep={async (file, choice, seen) =>
            unwrap(
              await commands.resolveUnmergeable(
                op.path,
                file,
                choice,
                op.other,
                isStashOperation(op.kind) ? op.other : null,
                seen,
              ),
            )}
          openFile={async (file) => unwrap(await commands.openFileInDefaultApp(op.path, file))}
          ondone={isStashOperation(op.kind) ? continueOperation : undefined}
          onlist={reportList}
          onback={backToGraph}
        />
      {/key}
    </div>
  {/if}
  {#if rebase !== null && rebaseShown}
    <div class="full-layer">
      {#key rebase.plan.base}
        <InteractiveRebase
          branch={rebase.plan.branch}
          baseShort={rebase.plan.baseShort}
          commits={rebase.plan.commits}
          pushed={rebase.pushed}
          onstart={startRebase}
          onback={() => (rebase = null)}
        />
      {/key}
    </div>
  {/if}
{:else if screen?.screen === "gitMissing"}
  <Welcome
    recent={[]}
    error={null}
    onopen={open}
    onchoose={chooseFolder}
    gitState={installRefusal !== null ? "refused" : gitWaiting ? "waiting" : "missing"}
    installOutput={installRefusal}
    {installAddress}
    oncopycommand={copyInstallText}
    oninstall={installGit}
    oncheck={recheckGit}
  />
{:else if screen?.screen === "welcome" || screen?.screen === "repositoryNotFound"}
  <Welcome
    {recent}
    {error}
    notFound={screen.screen === "repositoryNotFound" ? screen.path : null}
    onlocate={() => screen?.screen === "repositoryNotFound" && void locate(screen.path)}
    onremove={removeRecent}
    {profiles}
    onswitchprofile={switchProfile}
    onopen={open}
    onchoose={chooseFolder}
    onclone={(profileId) => void openClone(profileId)}
    emptyProfile={screen.screen === "welcome" ? emptyProfile : null}
    onprofiles={() => (settingsOpen = true)}
    noProfile={profiles.length === 0}
  />
{/if}

{#if paletteSettingsOpen && dataError === null}
  <div class="full-layer">
    <PaletteSettings
      palettes={customPalettes}
      chosen={palettes}
      theme={shownTheme}
      {halo}
      onsave={savePalette}
      ondelete={deletePalette}
      onexport={async (name, text) => unwrap(await commands.exportPalette(name, text))}
      onimport={async () => unwrap(await commands.importPalette())}
      onclose={() => (paletteSettingsOpen = false)}
    />
  </div>
{/if}

{#if abortAsk && operation !== null}
  <AbortMergeDialog
    kind={operation.kind}
    resolved={operation.resolved}
    busy={operationBusy}
    onabort={runAbort}
    oncancel={() => (abortAsk = false)}
  />
{/if}

{#if cloneDialog !== null && !settingsOpen}
  <CloneDialog
    {profiles}
    lastParent={cloneDialog.lastParent}
    busy={cloneDialog.busy}
    error={cloneDialog.error}
    refusal={cloneDialog.refusal}
    oncopykey={(sshKeyPath) => void sshApi.copyPublicKey(sshKeyPath).catch(() => undefined)}
    progress={cloneDialog.progress}
    initial={cloneDialog.draft ?? undefined}
    onclone={cloneRepository}
    oncancel={() => (cloneDialog = null)}
    oncancelclone={() => void commands.cancelClone()}
    oncreateprofile={createProfileFromClone}
    onchoosefolder={() => commands.chooseFolder()}
    onchecknotempty={(folder) => commands.folderNotEmpty(folder)}
  />
{/if}

{#if discardDialog && discardDialog.path === openPath}
  <DiscardDialog
    file={discardDialog.file}
    group={discardDialog.group}
    status={discardDialog.status}
    counts={discardDialog.counts}
    busy={discardDialog.busy}
    ondiscard={discardFile}
    oncancel={() => (discardDialog = null)}
  />
{/if}

{#if worktreeDialog && worktreeDialog.path === openPath}
  <DeleteWorktreeDialog
    plan={worktreeDialog.plan}
    busy={worktreeDialog.busy}
    ondelete={deleteWorktree}
    oncancel={() => (worktreeDialog = null)}
  />
{/if}

{#if resetHardDialog && resetHardDialog.path === openPath}
  <ResetHardDialog
    branch={resetHardDialog.branch}
    base={resetHardDialog.target}
    commits={resetHardDialog.commits}
    files={resetHardDialog.files}
    busy={resetHardDialog.busy}
    error={resetHardDialog.error}
    onreset={resetHard}
    oncancel={() => (resetHardDialog = null)}
  />
{/if}

{#if dropDialog && dropDialog.path === openPath}
  <DropStashDialog
    stash={dropDialog.name}
    summary={dropDialog.summary}
    busy={dropDialog.busy}
    ondrop={dropStash}
    oncancel={() => (dropDialog = null)}
  />
{/if}

{#if aboutOpen && dataError === null}
  <AboutDialog
    available={latestUpdate?.version ?? null}
    covered={changelogOpen}
    oncheck={checkForUpdates}
    onwhatsnew={() => (changelogOpen = true)}
    onopen={openReleasePage}
    onclose={() => (aboutOpen = false)}
  />
{/if}

{#if reportBugOpen && dataError === null}
  <ReportBugDialog
    bind:draft={bugDraft}
    version={bugVersion}
    system={bugSystem}
    error={bugReportError}
    oncontinue={continueBugReport}
    oncopy={copyBugReportAddress}
    oncancel={closeReportBug}
  />
{/if}

{#if changelogOpen && latestUpdate !== null}
  <ChangelogDialog
    releases={latestUpdate.releases}
    onopen={openReleasePage}
    onclose={() => (changelogOpen = false)}
    onlinkerror={(text) => emit({ variant: "error", text })}
  />
{/if}

{#if screen?.screen === "history"}
  <RefContextMenu
    menu={refMenu}
    worktree={menuWorktree}
    onopenworktree={openWorktree}
    ondeleteworktree={askDeleteWorktree}
    currentBranch={screen.repository.refs.find((r) => r.kind === "branch" && r.current)?.name ??
      null}
    onresetbranch={resetFromMenu}
    onCurrentBranch={menuOnCurrentBranch}
    mergeTarget={menuParentCount !== null && menuParentCount > 1}
    rootCommit={refMenu?.kind === "commit" && menuParentCount === 0}
    oninteractiverebase={openInteractiveRebase}
    {receiving}
    carriesBranch={menuCommitCarriesBranch}
    onmerge={(source, into) => integrateFromMenu("merge", source, into)}
    onrebase={(onto, into) => integrateFromMenu("rebase", onto, into)}
    oncherrypick={(target) => pickFromMenu(target, false)}
    onrevert={(target) => pickFromMenu(target, true)}
    onapplystash={(name) => stashFromMenu(() => restoreStash("apply", name))}
    onpopstash={(name) => stashFromMenu(() => restoreStash("pop", name))}
    ondropstash={askDropStash}
    oncheckout={(name) => checkout(name)}
    oncreatebranch={(commit) => {
      if (!operationBlocked) branchInput = { commit, source: "row" };
    }}
    onrenamebranch={(name) => {
      if (!operationBlocked) branchInput = { rename: name };
    }}
    {operationBlocked}
    ondeletebranch={askDeleteBranch}
    deleteConfirm={deleteConfirm !== null && deleteConfirm.path === openPath ? deleteConfirm : null}
    ondeleteconfirm={confirmDeleteBranch}
    ondeletecancel={() => (deleteConfirm = null)}
    ondeleteremote={askDeleteRemoteBranch}
    remoteDeleteConfirm={remoteDeleteConfirm !== null && remoteDeleteConfirm.path === openPath
      ? remoteDeleteConfirm
      : null}
    ondeleteremoteconfirm={confirmDeleteRemoteBranch}
    ondeleteremotecancel={() => (remoteDeleteConfirm = null)}
    oncreatetag={(commit) => (tagInput = { commit })}
    onpushtag={pushTag}
    {pushTagBlocked}
    ondeletetag={askDeleteTag}
    tagDeleteConfirm={tagDeleteConfirm !== null && tagDeleteConfirm.path === openPath
      ? tagDeleteConfirm
      : null}
    ontagdeleteconfirm={confirmDeleteTag}
    ontagdeletecancel={() => (tagDeleteConfirm = null)}
    ondiscard={(file, group, status) => {
      if (openPath !== null && !operationBlocked)
        discardDialog = {
          path: openPath,
          all: false,
          file,
          group,
          status,
          counts: null,
          busy: false,
        };
    }}
    onclose={() => (refMenu = null)}
  />
{/if}

{#if mismatch}
  <IdentityMismatch
    {mismatch}
    onoverwrite={overwriteIdentity}
    onimport={importLocalConfig}
    oncancel={() => (mismatchHidden = true)}
  />
{/if}

<!-- Dernier dans le DOM : Tab y arrive après les contrôles de l'écran ; z-index au-dessus des dialogues. -->
<ToastLayer />

<style>
  .stage {
    display: contents;
  }

  /* Écran plein par-dessus `History` : `ConflictResolver`, `InteractiveRebase`, `PaletteSettings`. */
  .full-layer {
    position: fixed;
    inset: var(--banner-h, 0px) 0 0 0;
    z-index: 10;
  }

  /* Le bandeau d'opération est fixé en haut : les écrans de la page commencent dessous. */
  :global(body) {
    padding-top: var(--banner-h, 0px);
    box-sizing: border-box;
  }
</style>
