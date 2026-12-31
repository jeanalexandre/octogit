<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import type {
    Column,
    CommitDetailView,
    CommitView,
    FileChangeView,
    MismatchView,
    ProfileView,
    PushCheckView,
    RecentView,
    RepositoryView,
    SyncAction,
    CustomPaletteView,
    Palettes,
    Theme,
    WorkingTreeView,
  } from "../bindings";
  import type { ColumnWidths } from "../columnWidths";
  import {
    branchNameMessage,
    tagNameMessage,
    type BranchInput,
    type BranchNameVerdict,
    type TagNameVerdict,
  } from "../branchInput";
  import BranchSidebar from "../components/BranchSidebar.svelte";
  import CommitDetail from "../components/CommitDetail.svelte";
  import CommitGraph from "../components/CommitGraph.svelte";
  import ErrorDetails from "../components/ErrorDetails.svelte";
  import FetchStatus from "../components/FetchStatus.svelte";
  import ForcePushWarning from "../components/ForcePushWarning.svelte";
  import ProfileBadge from "../components/ProfileBadge.svelte";
  import PushButton from "../components/PushButton.svelte";
  import RepoPicker from "../components/RepoPicker.svelte";
  import SearchBox from "../components/SearchBox.svelte";
  import type { ForcePushPhase } from "../forcePush";
  import { splitGitError } from "../gitError";
  import { OVERLAYS } from "../overlays";
  import { commandKey } from "../modifier";
  import { searchResults, shaTarget, stepPosition } from "../search";
  import { emit } from "../toasts.svelte";
  import { wipCounts } from "../wipCounts";
  import StashButtons from "../components/StashButtons.svelte";
  import SyncButton from "../components/SyncButton.svelte";
  import ThemeSwitch from "../components/ThemeSwitch.svelte";
  import Toolbar from "../components/Toolbar.svelte";
  import WorkingChanges from "../components/WorkingChanges.svelte";

  let {
    repository,
    recent,
    error,
    hiddenColumns,
    lastFetched = null,
    fetchOffline = false,
    pushRemotes = null,
    onpushremote,
    oncancelpushremote,
    collapsedFolders = [],
    sectionHeights = {},
    collapsedSections = [],
    openId = 0,
    graphWidth = null,
    ongraphwidth,
    panelCollapsed = false,
    onpaneltoggle,
    onopen,
    onchoose,
    onclone,
    onhidecolumns,
    columnWidths = {},
    oncolumnwidth,
    ontogglefolder,
    onsectionheight,
    onsectiontoggle,
    onrefclick,
    selectedRef = null,
    onrefdblclick,
    onrefcontextmenu,
    onworktreeopen,
    onworktreecontextmenu,
    oncommitcontextmenu,
    branchInput = $bindable(null),
    checkBranchName = async () => "valid",
    oncreatebranch,
    tagInput = $bindable(null),
    checkTagName = async () => "valid",
    oncreatetag,
    onrenamebranch,
    oncheckout,
    checkoutNotice = null,
    checkoutStarts = 0,
    loadDetail,
    searchMessages = async () => [],
    loadGraph,
    workingTree = null,
    onstageall,
    onunstageall,
    ondiscardall,
    oncommit,
    onamendmessage,
    commitEmail = null,
    blocked = null,
    merging = false,
    operationBlocked = false,
    onfixidentity,
    profiles = [],
    manualProfile = false,
    onchooseprofile,
    onswitchprofile,
    onresetprofile,
    oneditprofiles,
    syncAction = "fetchAll",
    syncing = false,
    onsync,
    onsyncaction,
    pushing = false,
    onpush,
    pushCheck = null,
    fixingCommits = false,
    onfixcommits,
    rewrite = false,
    forcePhase = null,
    forceWarning = null,
    onforcepush,
    onconfirmforcepush,
    oncancelforcepush,
    onopendiff,
    onopenworking,
    openDiff = null,
    diffView,
    onclosediff,
    onfilecontextmenu,
    onstash,
    onpopstash,
    oncherrypick,
    onrevert,
    theme = "system",
    onthemechange,
    palettes,
    onpaletteschange,
    customPalettes,
    oneditpalettes,
    covered = false,
    halo = true,
    onhalochange,
    onreportbug,
  }: {
    /** Icône « Report a bug » de la `Toolbar` : ouvre `ReportBugDialog`. */
    onreportbug?: () => void;
    /** Palettes (thème sombre, thème clair) et Halo choisis, globaux (menu de la flèche de `ThemeSwitch`). */
    palettes?: Palettes;
    onpaletteschange?: (palettes: Palettes) => void;
    /** Palettes personnelles du même menu, et « Edit palettes… ». */
    customPalettes?: CustomPaletteView[];
    oneditpalettes?: () => void;
    /** Un écran plein couvre `History` : ses raccourcis (flèches, Cmd+F) sont sans effet. */
    covered?: boolean;
    halo?: boolean;
    onhalochange?: (halo: boolean) => void;
    /** Thème choisi, global (`ThemeSwitch` de la seconde ligne de l'en-tête). */
    theme?: Theme;
    /** Clic sur un segment de `ThemeSwitch`. */
    onthemechange?: (theme: Theme) => void;
    /** Boutons Cherry-pick et Revert de `CommitDetail` : l'identifiant complet du commit, sans dialogue. */
    oncherrypick?: (commit: string) => void;
    onrevert?: (commit: string) => void;
    /** Stash de `StashButtons` (message optionnel) ; rejette avec le message de Git si refusé. */
    onstash?: (message: string | null) => Promise<void>;
    /** Pop de `StashButtons` : le stash nommé, `null` pour le dernier ; rejette avec le message de Git si refusé. */
    onpopstash?: (name: string | null) => Promise<void>;
    /** Clic sur un fichier de `WorkingChanges` : ouvre `DiffView` (mode travail ou indexé) sur ce groupe de fichiers. */
    onopenworking?: (open: {
      group: "unstaged" | "staged";
      files: FileChangeView[];
      start: number;
    }) => void;
    /** Clic droit, touche menu ou Maj+F10 sur un fichier d'un groupe de `WorkingChanges`. */
    onfilecontextmenu?: (
      group: "unstaged" | "staged",
      file: FileChangeView,
      event: MouseEvent,
    ) => void;
    /** Identifiants des commits du dépôt affiché dont le message complet (description comprise) contient la saisie, sans casse ; rejette si la lecture échoue. */
    searchMessages?: (query: string) => Promise<string[]>;
    /**
     * Mise en page du graphe avec la lane de la courante réservée pour la ligne WIP (`wip` vrai), recalculée par le cœur
     * quand la ligne WIP apparaît ; `null` si la lecture échoue. Sans elle, le graphe garde la mise en page de `repository`.
     */
    loadGraph?: (wip: boolean) => Promise<CommitView[] | null>;
    /** Fichier ouvert dans `DiffView` (`commit` : identifiant complet, mode commit), ou `null` : le graphe est affiché. */
    openDiff?: { mode: "commit" | "work" | "staged"; commit: string; path: string } | null;
    /** `DiffView` de `openDiff`, rendu à la place du graphe. */
    diffView?: Snippet;
    /** Le graphe doit revenir (autre ligne sélectionnée, saisie ouverte dans le graphe) : le parent oublie `openDiff`. */
    onclosediff?: () => void;
    /** Clic sur un fichier de `CommitDetail` : ouvre `DiffView` (mode commit) sur ce fichier, à la place du graphe. */
    onopendiff?: (open: {
      commit: string;
      parent: string | null;
      summary: string;
      files: FileChangeView[];
      start: number;
    }) => void;
    /** Clic droit, touche menu ou Maj+F10 sur une ligne de commit du graphe : son menu (« Create branch here »). */
    oncommitcontextmenu?: (id: string, event: MouseEvent) => void;
    /** Saisie en ligne du nom d'une branche à créer (Branch, « Create branch here »), ou `null` : liable par le parent. */
    branchInput?: BranchInput | null;
    /** Verdict de Git sur le nom tapé (`check_branch_name`), pendant la saisie. */
    checkBranchName?: (name: string) => Promise<BranchNameVerdict>;
    /** Entrée sur un nom accepté : crée la branche sur ce commit et la rend courante. */
    oncreatebranch?: (name: string, commit: string) => void;
    /** Saisie en ligne du nom (et du message optionnel) d'un tag à créer sur ce commit (« Create tag »), ou `null` : liable par le parent. */
    tagInput?: { commit: string } | null;
    /** Verdict de Git sur le nom de tag tapé (`check_tag_name`), pendant la saisie. */
    checkTagName?: (name: string) => Promise<TagNameVerdict>;
    /** Entrée sur un nom de tag accepté : crée le tag sur ce commit, annoté si `message` n'est pas vide. */
    oncreatetag?: (name: string, commit: string, message: string) => void;
    /** Entrée sur un nom accepté de la saisie d'un renommage : renomme la branche locale `old` en `name`. */
    onrenamebranch?: (old: string, name: string) => void;
    /** Des commits déjà poussés ont été réécrits en local (`get_force_push_check`) : `PushButton` demande un second clic. */
    rewrite?: boolean;
    /** Étape du force push demandé par `PushButton`, ou `null` au repos. */
    forcePhase?: ForcePushPhase | null;
    /** Texte de la barre d'avertissement sous la `Toolbar` tant que la confirmation est en attente, sinon `null`. */
    forceWarning?: string | null;
    /** Premier clic de `PushButton` après une réécriture : demande la confirmation (ne pousse rien). */
    onforcepush?: () => void;
    /** Second clic : lance le force push. */
    onconfirmforcepush?: () => void;
    /** Échap, clic ou focus hors de `PushButton` : annule la confirmation. */
    oncancelforcepush?: () => void;
    /** Une réécriture « Fix commit identity » (commits à pousser fautifs) est en cours. */
    fixingCommits?: boolean;
    /** « Fix commit identity » du menu de `ProfileBadge` : réécrit les commits à pousser fautifs. */
    onfixcommits?: () => void | Promise<void>;
    /** Commits à pousser de la branche courante et leur classement (`get_push_check`), ou `null` tant qu'il n'est pas lu. */
    pushCheck?: PushCheckView | null;
    /** Un push lancé par `PushButton` est en cours. */
    pushing?: boolean;
    /** Clic sur `PushButton` : pousse la branche courante (ou la publie sur `origin`). */
    onpush?: () => void;
    /** Action par défaut de `SyncButton`, commune à tous les dépôts. */
    syncAction?: SyncAction;
    /** Un Fetch All ou un Pull lancé par `SyncButton` est en cours. */
    syncing?: boolean;
    /** Clic sur `SyncButton` : lance l'action par défaut. */
    onsync?: () => void;
    /** Le menu de `SyncButton` choisit une nouvelle action par défaut (sans la lancer). */
    onsyncaction?: (action: SyncAction) => void;
    /** Profils dans l'ordre de la liste (menu de `ProfileBadge`). */
    profiles?: ProfileView[];
    /** Un choix manuel de profil est mémorisé pour ce dépôt (« Reset to rules » actif). */
    manualProfile?: boolean;
    /** Menu de `ProfileBadge` : choisit ce profil à la main ; rejette avec un message si l'action échoue. */
    onchooseprofile?: (id: string) => Promise<void>;
    /** Sélecteur de profil de `RepoPicker` : ouvre le dernier dépôt présent du profil choisi (`null` : « No profile »). */
    onswitchprofile?: (profileId: string | null) => void;
    /** Menu de `ProfileBadge` : « Reset to rules » ; rejette avec un message si l'action échoue. */
    onresetprofile?: () => Promise<void>;
    /** Menu de `ProfileBadge` : « Edit profiles… » ouvre `ProfileSettings`. */
    oneditprofiles?: () => void;
    /** Écart actuel entre le `.git/config` local et le profil (état bloqué de `WorkingChanges`), ou `null`. */
    blocked?: MismatchView | null;
    /** Un merge est en cours : Commit et Amend de `WorkingChanges` sont désactivés (« Merge in progress »). */
    merging?: boolean;
    /**
     * Une opération (merge, rebase, cherry-pick, revert, conflit de Pop ou d'Apply) est en cours dans le dépôt : checkout,
     * Branch, Stash, Pop, Fetch All, Pull et Push sont désactivés, et plus aucune saisie en ligne ne se valide.
     */
    operationBlocked?: boolean;
    /** « Fix repository identity » : écrit les valeurs du profil ; rejette avec un message si l'écriture échoue. */
    onfixidentity?: () => Promise<void>;
    /** Fichiers non indexés et indexés du dépôt (ligne WIP, `WorkingChanges`), ou `null` tant qu'ils ne sont pas lus. */
    workingTree?: WorkingTreeView | null;
    /** Stage all de `WorkingChanges`. */
    onstageall?: () => void;
    /** Unstage all de `WorkingChanges`. */
    onunstageall?: () => void;
    /** « Discard all » de `WorkingChanges` : le parent ouvre `DiscardDialog`. */
    ondiscardall?: () => void;
    /** Commit ou amend des fichiers indexés (`WorkingChanges`) ; rejette avec le message de Git si refusé. */
    oncommit?: (summary: string, description: string, amend: boolean) => Promise<void>;
    /** Amend du seul message du dernier commit (`CommitDetail`) ; rejette avec le message de Git si refusé. */
    onamendmessage?: (summary: string, description: string) => Promise<void>;
    /** Adresse e-mail effective des commits (`.git/config` local), ou `null` si inconnue. */
    commitEmail?: string | null;
    /** Double-clic sur une branche de `BranchSidebar` ou sur l'étiquette d'une ref du graphe : checkout. */
    onrefdblclick?: (name: string) => void;
    /** Clic sur une branche de `BranchSidebar` ou une étiquette du graphe : sélection de la branche qui reçoit. */
    onrefclick?: (name: string) => void;
    /** Branche sélectionnée comme celle qui reçoit (marque de `BranchSidebar`), ou `null`. */
    selectedRef?: string | null;
    /** Clic droit, touche menu ou Maj+F10 sur une branche de `BranchSidebar` ou une étiquette du graphe : `RefContextMenu`. */
    onrefcontextmenu?: (name: string, event: MouseEvent) => void;
    /** Double-clic ou Entrée sur un worktree (`BranchSidebar`, étiquette d'une HEAD détachée) : l'ouvre dans `History`. */
    onworktreeopen?: (path: string) => void;
    /** Clic droit, touche menu ou Maj+F10 sur un worktree : son menu. */
    onworktreecontextmenu?: (path: string, event: MouseEvent) => void;
    /** Choix d'une branche dans le sélecteur de `Toolbar` : checkout. */
    oncheckout?: (name: string) => void;
    /** Message d'une ligne du dernier checkout refusé ou échoué (près de l'en-tête), ou `null`. */
    checkoutNotice?: string | null;
    /** Augmente à chaque checkout lancé : `BranchSidebar` ferme son volet flottant. */
    checkoutStarts?: number;
    repository: RepositoryView;
    recent: RecentView[];
    /** Message du dernier dossier refusé, ou `null`. */
    error: string | null;
    /** Colonnes du graphe masquées par l'utilisateur. */
    hiddenColumns: Column[];
    /** Secondes depuis l'epoch du dernier fetch réussi, ou `null`. */
    lastFetched?: number | null;
    /** Le dernier fetch a échoué faute de réseau : `FetchStatus` dit « offline » (le dernier âge est gardé). */
    fetchOffline?: boolean;
    /** Remotes proposés par `PushButton` (branche « Not published », dépôt sans `origin`), ou `null` : pas de liste. */
    pushRemotes?: string[] | null;
    /** Un remote de la liste de `PushButton` est choisi : la branche y est publiée. */
    onpushremote?: (remote: string) => void;
    /** La liste des remotes de `PushButton` est fermée sans rien pousser. */
    oncancelpushremote?: () => void;
    onopen: (path: string) => void;
    onchoose: () => void;
    /** « Clone… » du `RepoPicker` : ouvre `CloneDialog`. */
    onclone?: () => void;
    onhidecolumns: (columns: Column[]) => void;
    /** Largeurs réglées des colonnes refs, auteur, date et SHA (pixels), communes à tous les dépôts. */
    columnWidths?: ColumnWidths;
    /** Fin d'un réglage d'une de ces largeurs : toutes les largeurs réglées. */
    oncolumnwidth?: (widths: ColumnWidths) => void;
    /** Clés des dossiers repliés de `BranchSidebar` pour ce dépôt. */
    collapsedFolders?: string[];
    /** Un dossier de `BranchSidebar` se replie ou se déplie : à mémoriser. */
    ontogglefolder?: (key: string, collapsed: boolean) => void;
    /** Hauteurs réglées des sections de `BranchSidebar` (pixels, par section), communes à tous les dépôts. */
    sectionHeights?: Record<string, number>;
    /** Sections de `BranchSidebar` repliées, communes à tous les dépôts. */
    collapsedSections?: string[];
    /** Change à chaque ouverture de dépôt : les hauteurs par défaut sont recalculées alors. */
    openId?: number;
    /** Largeur du graphe réglée pour ce dépôt (pixels), ou `null` : défaut calculé à l'ouverture. */
    graphWidth?: number | null;
    /** Fin d'un réglage de la largeur du graphe : la largeur, ou `null` pour le défaut. */
    ongraphwidth?: (width: number | null) => void;
    /** `BranchSidebar` est replié en bande d'icônes, pour tous les dépôts. */
    panelCollapsed?: boolean;
    /** Le panneau se replie ou se déplie : à mémoriser. */
    onpaneltoggle?: (collapsed: boolean) => void;
    /** Fin d'un réglage de hauteur : la hauteur, ou `null` pour le défaut. */
    onsectionheight?: (section: string, height: number | null) => void;
    /** Une section de `BranchSidebar` se replie ou se déplie : à mémoriser. */
    onsectiontoggle?: (section: string, collapsed: boolean) => void;
    /** Lit le détail d'un commit du dépôt affiché ; rejette si la lecture échoue. */
    loadDetail: (id: string) => Promise<CommitDetailView>;
  } = $props();

  /** La ligne WIP est sélectionnée à l'ouverture d'un dépôt ; sinon `selected` est le commit choisi. */
  let wipSelected = $state(true);
  let selected: string | null = $state(null);
  let detail: CommitDetailView | null = $state(null);
  /** Dernier commit dont le `CommitDetail` porte le formulaire d'Amend (arbre propre à la sélection), sinon `null`. */
  let amendable: string | null = $state(null);
  /** Ligne désélectionnée par clic (`null` = WIP) : la première touche ↑ / ↓ la resélectionne ; `undefined` sinon. */
  let deselectedRow: string | null | undefined;

  /** Vrai de l'ouverture d'un dépôt jusqu'à la première lecture de l'arbre : la sélection initiale en dépend. */
  let initialPending = true;
  let lastOpen: unknown = undefined;
  $effect.pre(() => {
    const open = openId;
    untrack(() => {
      if (open !== lastOpen) {
        initialPending = true;
        selectWip();
        // Un autre dépôt s'ouvre : une saisie en cours ne le suit pas (celle posée avant le premier rendu reste).
        if (lastOpen !== undefined) {
          branchInput = null;
          tagInput = null;
          resetSearch();
        }
      }
      lastOpen = open;
    });
  });

  /** Clic simple isolé sur la ligne sélectionnée : plus de sélection, plus de panneau. */
  function deselect() {
    if (!wipSelected && selected === null) return;
    deselectedRow = wipSelected ? null : selected;
    wipSelected = false;
    selected = null;
    amendable = null;
    detail = null;
  }

  function selectWip() {
    deselectedRow = undefined;
    wipSelected = true;
    selected = null;
    amendable = null;
    detail = null;
  }

  const changedFiles = $derived(
    workingTree === null
      ? null
      : new Set([...workingTree.unstaged, ...workingTree.staged].map((f) => f.path)).size,
  );

  /** Compteurs par statut de la ligne WIP. */
  const wipCountsOf = $derived(workingTree === null ? null : wipCounts(workingTree));

  const current = $derived(repository.refs.find((r) => r.kind === "branch" && r.current));

  /** Commit de HEAD : le sommet de la branche courante, ou le commit d'une HEAD détachée. */
  const headId = $derived(current?.target ?? repository.worktrees.find((w) => w.current)?.head);

  /** Dernier commit de la branche courante ou de la HEAD détachée (à défaut, le premier du graphe). */
  const lastCommitId = $derived(
    repository.commits.find((c) => c.id === headId)?.id ?? repository.commits[0]?.id ?? null,
  );

  /** La ligne WIP n'existe que s'il y a des changements, ou seule dans un dépôt sans commit. */
  const showWip = $derived(repository.commits.length === 0 || (changedFiles ?? 0) > 0);

  /**
   * Mise en page avec la ligne WIP, valable pour les `commits` de `repository` qui l'ont servie. Arbre propre : la mise
   * en page de `repository` (sans lane réservée) ; elle revient dès que le WIP disparaît.
   */
  let wipGraph = $state.raw<{ source: CommitView[]; commits: CommitView[] } | null>(null);
  const graphCommits = $derived(
    wipGraph !== null && showWip && wipGraph.source === repository.commits
      ? wipGraph.commits
      : repository.commits,
  );
  let graphAsked = 0;
  $effect(() => {
    const source = repository.commits;
    const wip = showWip && source.length > 0;
    untrack(() => {
      const ask = ++graphAsked;
      if (!wip || !loadGraph) {
        wipGraph = null;
        return;
      }
      void loadGraph(true)
        .then((commits) => {
          if (ask === graphAsked && commits !== null) wipGraph = { source, commits };
        })
        .catch(() => undefined);
    });
  });

  // Arbre propre : le dernier commit est sélectionné à l'ouverture, et quand l'arbre le devient avec la ligne WIP sélectionnée.
  $effect.pre(() => {
    void openId;
    const files = changedFiles;
    const last = lastCommitId;
    untrack(() => {
      if (files === null) return;
      const first = initialPending;
      initialPending = false;
      if (files === 0 && last !== null && (first || wipSelected)) void select(last);
    });
  });

  async function select(id: string) {
    // Un choix fait avant la lecture de l'arbre n'est pas écrasé par la sélection initiale.
    initialPending = false;
    const opened = repository.path;
    const before = { wipSelected, selected, amendable, detail };
    const rememberedRow = deselectedRow;
    deselectedRow = undefined;
    wipSelected = false;
    selected = id;
    // Décidée ici, pas recalculée ensuite : la ligne WIP qui apparaît pendant la saisie ne retire pas le formulaire.
    amendable = changedFiles === 0 && id === current?.target ? id : null;
    detail = null;
    try {
      const loaded = await loadDetail(id);
      if (selected === id) detail = loaded;
    } catch (e) {
      // Un autre commit choisi, ou un autre dépôt affiché depuis : cet échec ne les concerne pas.
      if (selected !== id || repository.path !== opened) return;
      // Lecture en échec : `Toast` d'erreur, la sélection et le détail d'avant restent affichés.
      ({ wipSelected, selected, amendable, detail } = before);
      deselectedRow = rememberedRow;
      const { message, details } = splitGitError(
        typeof e === "string" ? e : "Could not read this commit.",
      );
      emit({ variant: "error", text: message, details });
    }
  }

  /** Délai entre la dernière frappe et la lecture des descriptions par le cœur (une lecture par pause, pas par touche). */
  const SEARCH_DELAY = 150;
  let searchBox: ReturnType<typeof SearchBox> | undefined = $state();
  /** Saisie affichée. */
  let query = $state("");
  let matchesOnly = $state(false);
  /** Saisie lue (sans espaces autour) avec les commits dont la description correspond : ce que les résultats reflètent. */
  let settled = $state({ query: "", described: new Set<string>() });
  /** Rang (depuis 0) du résultat sélectionné par la recherche. */
  let position = $state(0);
  /** Change à chaque résultat choisi : le graphe défile alors jusqu'à lui. */
  let reveal: { id: string | null } | null = $state(null);
  let searchSeq = 0;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(searchTimer));

  /** Les lignes de stash ne sont pas des résultats de recherche de message. */
  const stashTargets = $derived(
    new Set(repository.refs.filter((r) => r.kind === "stash").map((r) => r.target)),
  );
  const results = $derived(
    searchResults(repository.commits, settled.query, settled.described, stashTargets),
  );
  const resultSet = $derived(new Set(results));
  const active = $derived(results.length === 0 ? 0 : Math.min(position, results.length - 1));

  /** Sélectionne le résultat de rang `rank` et y fait défiler le graphe. */
  function pick(list: string[], rank: number) {
    position = rank;
    void select(list[rank]);
    reveal = { id: list[rank] };
  }

  /** La saisie est lue : ses résultats s'affichent, le premier (ou le commit d'un SHA collé) est sélectionné. */
  function settle(text: string, described: Set<string>) {
    settled = { query: text, described };
    const list = searchResults(repository.commits, text, described, stashTargets);
    if (list.length === 0) {
      position = 0;
      return;
    }
    const target = shaTarget(repository.commits, text);
    const at = target === null ? -1 : list.indexOf(target);
    pick(list, Math.max(0, at));
  }

  function typeSearch(value: string) {
    query = value;
    const text = value.trim();
    const seq = ++searchSeq;
    clearTimeout(searchTimer);
    if (text === "") {
      settle("", new Set());
      return;
    }
    searchTimer = setTimeout(async () => {
      let ids: string[] = [];
      try {
        ids = await searchMessages(text);
      } catch {
        // Sans la lecture des descriptions, le résumé, l'auteur et le SHA restent cherchés.
      }
      if (seq === searchSeq) settle(text, new Set(ids));
    }, SEARCH_DELAY);
  }

  function stepSearch(delta: 1 | -1) {
    if (results.length === 0) return;
    // Le commit sélectionné, s'il est un résultat, est le point de départ ; sinon la position de la recherche.
    const at = selected === null ? -1 : results.indexOf(selected);
    pick(results, stepPosition(at >= 0 ? at : active, results.length, delta));
  }

  function resetSearch() {
    query = "";
    matchesOnly = false;
    searchSeq += 1;
    clearTimeout(searchTimer);
    settled = { query: "", described: new Set() };
    position = 0;
    reveal = null;
  }

  /** Champs de saisie, `BranchSidebar` : ils gardent leurs flèches. */
  const OWN_ARROWS =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), nav';

  /** Lignes du graphe dans l'ordre affiché : `null` pour WIP, puis les commits et stashes montrés par `CommitGraph`. */
  const graphRows = $derived([
    ...(showWip ? [null] : []),
    ...(matchesOnly && results.length > 0
      ? repository.commits.filter((c) => resultSet.has(c.id))
      : repository.commits
    ).map((c) => c.id),
  ]);

  /** ↑ ligne précédente (plus récente), ↓ suivante, sans bouclage ; le graphe défile pour garder la ligne en vue. */
  function stepRow(delta: 1 | -1) {
    // Ligne désélectionnée par clic : la première touche, quel que son sens, resélectionne cette même ligne.
    const none = !wipSelected && selected === null;
    const back = none && deselectedRow !== undefined ? graphRows.indexOf(deselectedRow) : -1;
    // Ligne mémorisée disparue : comportement d'une absence de sélection (↓ la première ligne, ↑ rien).
    const at = none ? -1 : graphRows.indexOf(wipSelected ? null : selected);
    const next = back >= 0 ? back : at < 0 ? (delta === 1 ? 0 : -1) : at + delta;
    if (next < 0 || next >= graphRows.length || (next === at && back < 0)) return;
    const id = graphRows[next];
    if (id === null) selectWip();
    else void select(id);
    reveal = { id };
  }

  function onkeydown(event: KeyboardEvent) {
    if (covered) return;
    // Cmd+F (Ctrl+F hors macOS) : le focus va à `SearchBox`, sa saisie est sélectionnée.
    if (commandKey(event) && !event.altKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      searchBox?.focus();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    // Diff ouvert : le graphe est caché, les flèches ne changent pas sa sélection et gardent leur effet natif.
    if (diffShown) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(OWN_ARROWS) || document.querySelector(OVERLAYS)) return;
    event.preventDefault();
    stepRow(event.key === "ArrowDown" ? 1 : -1);
  }

  /** Message sous le champ de la saisie en ligne ; la réponse d'une vérification périmée est ignorée. */
  let inputMessage: string | null = $state(null);
  let checkSeq = 0;

  // Une saisie qui s'ouvre, se ferme ou change de commit repart sans message ni vérification en vol.
  let lastInput: unknown = undefined;
  $effect.pre(() => {
    const input = branchInput;
    untrack(() => {
      if (input !== lastInput) {
        inputMessage = null;
        checkSeq += 1;
      }
      lastInput = input;
    });
  });

  /** Message du nom `name`, ou `null` s'il est accepté (ou vide : rien à dire encore). */
  async function messageFor(name: string): Promise<string | null> {
    if (name === "") return null;
    if (repository.refs.some((r) => r.kind === "branch" && r.name === name))
      return branchNameMessage(name, "exists");
    try {
      return branchNameMessage(name, await checkBranchName(name));
    } catch {
      return null;
    }
  }

  function startBranch(commit: string, source: "toolbar" | "row" | "detail") {
    if (operationBlocked) return;
    branchInput = { commit, source };
  }

  // Une opération détectée pendant une saisie (Branch, « Create branch here », Rename) la ferme : rien ne se valide.
  $effect(() => {
    if (operationBlocked && untrack(() => branchInput) !== null) branchInput = null;
  });

  /** D'où vient le dernier menu de branche : le graphe ou `BranchSidebar` (Rename y ouvre son champ). */
  let menuSource: "graph" | "sidebar" = "graph";
  const fromGraph = (name: string, event: MouseEvent) => {
    menuSource = "graph";
    onrefcontextmenu?.(name, event);
  };
  const fromSidebar = (name: string, event: MouseEvent) => {
    menuSource = "sidebar";
    onrefcontextmenu?.(name, event);
  };

  /** Où s'ouvre la saisie d'un renommage : le graphe si le sommet de la branche y est, sinon sa ligne de la barre latérale. */
  const renameSource = $derived.by((): "graph" | "sidebar" => {
    if (branchInput === null || branchInput.rename === undefined) return "graph";
    const name = branchInput.rename;
    const tip = repository.refs.find((r) => r.kind === "branch" && r.name === name)?.target;
    const wanted = branchInput.source ?? menuSource;
    return wanted === "graph" && repository.commits.some((c) => c.id === tip) ? "graph" : "sidebar";
  });

  /** Focus sur la branche : sa ligne de `BranchSidebar` ou la ligne de son sommet dans le graphe. */
  function focusBranchRow(name: string, source: "graph" | "sidebar") {
    if (source === "sidebar") {
      const rows = document.querySelectorAll<HTMLElement>("[data-ref-name]");
      for (const row of rows) if (row.dataset.refName === name) return row.focus();
    }
    const tip = repository.refs.find((r) => r.kind === "branch" && r.name === name)?.target;
    if (tip) document.querySelector<HTMLElement>(`[data-commit="${tip}"]`)?.focus();
  }

  /** Rend le focus au geste qui a ouvert la saisie (`source` : où le champ d'un renommage était ouvert). */
  function refocus(input: BranchInput, source: "graph" | "sidebar" = "graph") {
    if (input.rename !== undefined) {
      focusBranchRow(input.rename, source);
      return;
    }
    const selector =
      input.source === "toolbar"
        ? "[data-branch-button]"
        : input.source === "detail"
          ? "[data-create-branch]"
          : `[data-commit="${input.commit}"]`;
    document.querySelector<HTMLElement>(selector)?.focus();
  }

  /** Après un renommage accepté : le focus va à la branche sous son nouveau nom, dès que le dépôt relu l'affiche. */
  let focusAfterRename: { name: string; source: "graph" | "sidebar" } | null = null;
  $effect(() => {
    void repository;
    untrack(() => {
      const next = focusAfterRename;
      if (
        next === null ||
        !repository.refs.some((r) => r.kind === "branch" && r.name === next.name)
      )
        return;
      focusAfterRename = null;
      focusBranchRow(next.name, next.source);
    });
  });

  function closeInput() {
    const input = branchInput;
    const source = renameSource;
    branchInput = null;
    if (input) refocus(input, source);
  }

  async function typeBranchName(name: string) {
    const seq = ++checkSeq;
    if (name === "") {
      inputMessage = null;
      return;
    }
    const message = await messageFor(name);
    if (seq === checkSeq) inputMessage = message;
  }

  /** Entrée : le nom est revérifié avant tout, puis la branche se crée si rien ne l'empêche. */
  async function submitBranchName(name: string) {
    const input = branchInput;
    if (name === "" || input === null || operationBlocked) return;
    const seq = ++checkSeq;
    const message = await messageFor(name);
    if (seq !== checkSeq || branchInput !== input || operationBlocked) return;
    if (message !== null) {
      inputMessage = message;
      return;
    }
    const source = renameSource;
    branchInput = null;
    if (input.rename !== undefined) {
      focusAfterRename = { name, source };
      onrenamebranch?.(input.rename, name);
      return;
    }
    refocus(input);
    oncreatebranch?.(name, input.commit);
  }

  const inputField = $derived(
    branchInput === null
      ? null
      : {
          label: "Branch name",
          initial: branchInput.rename,
          message: inputMessage,
          oninput: typeBranchName,
          onsubmit: submitBranchName,
          oncancel: closeInput,
        },
  );

  /** Message sous le champ de la saisie d'un tag ; la réponse d'une vérification périmée est ignorée. */
  let tagMessage: string | null = $state(null);
  let tagSeq = 0;

  // Une saisie de tag qui s'ouvre, se ferme ou change de commit repart sans message ni vérification en vol.
  let lastTagInput: unknown = undefined;
  $effect.pre(() => {
    const input = tagInput;
    untrack(() => {
      if (input !== lastTagInput) {
        tagMessage = null;
        tagSeq += 1;
      }
      lastTagInput = input;
    });
  });

  /** Message du nom de tag `name`, ou `null` s'il est accepté (ou vide : rien à dire encore). */
  async function tagMessageFor(name: string): Promise<string | null> {
    if (name === "") return null;
    if (repository.refs.some((r) => r.kind === "tag" && r.name === name))
      return tagNameMessage(name, "exists");
    try {
      return tagNameMessage(name, await checkTagName(name));
    } catch {
      return null;
    }
  }

  function closeTagInput() {
    const input = tagInput;
    tagInput = null;
    if (input) document.querySelector<HTMLElement>(`[data-commit="${input.commit}"]`)?.focus();
  }

  async function typeTagName(name: string) {
    const seq = ++tagSeq;
    if (name === "") {
      tagMessage = null;
      return;
    }
    const message = await tagMessageFor(name);
    if (seq === tagSeq) tagMessage = message;
  }

  /** Entrée : le nom est revérifié avant tout, puis le tag se crée si rien ne l'empêche. */
  async function submitTag(name: string, note = "") {
    const input = tagInput;
    if (name === "" || input === null) return;
    const seq = ++tagSeq;
    const message = await tagMessageFor(name);
    if (seq !== tagSeq || tagInput !== input) return;
    if (message !== null) {
      tagMessage = message;
      return;
    }
    tagInput = null;
    document.querySelector<HTMLElement>(`[data-commit="${input.commit}"]`)?.focus();
    oncreatetag?.(name, input.commit, note);
  }

  /** Saisie dans la colonne des refs du graphe : tag à créer, branche à créer, ou renommage lancé depuis le graphe. */
  const inline = $derived.by(() => {
    if (tagInput !== null) {
      return {
        commit: tagInput.commit,
        label: "Tag name",
        note: { label: "Tag message (optional)" },
        message: tagMessage,
        oninput: typeTagName,
        onsubmit: submitTag,
        oncancel: closeTagInput,
      };
    }
    if (branchInput === null || inputField === null) return null;
    if (branchInput.rename === undefined) return { commit: branchInput.commit, ...inputField };
    if (renameSource !== "graph") return null;
    const name = branchInput.rename;
    const tip = repository.refs.find((r) => r.kind === "branch" && r.name === name)?.target;
    return tip === undefined ? null : { commit: tip, ...inputField };
  });

  /** Saisie dans la ligne de la branche de `BranchSidebar` : renommage lancé depuis la barre latérale. */
  const renaming = $derived(
    branchInput?.rename !== undefined && inputField !== null && renameSource === "sidebar"
      ? { name: branchInput.rename, ...inputField }
      : null,
  );

  /**
   * `DiffView` occupe la place du graphe tant que la ligne d'où il vient est sélectionnée et que rien ne se saisit dans
   * le graphe : tout geste qui sélectionne une autre ligne, d'où qu'il vienne, le ferme. Le graphe reste monté dessous
   * (sélection et défilement intacts).
   */
  const diffShown = $derived(
    openDiff !== null &&
      inline === null &&
      (openDiff.mode === "commit" ? !wipSelected && selected === openDiff.commit : wipSelected),
  );
  $effect(() => {
    if (openDiff !== null && !diffShown) untrack(() => onclosediff?.());
  });

  /** Ouvrir un fichier abandonne la saisie en cours dans le graphe, que le diff va cacher. */
  function leaveInline() {
    if (inline === null) return;
    branchInput = null;
    tagInput = null;
  }

  /**
   * Clic sur une branche de `BranchSidebar` (un tag ou un stash n'a pas de clic) : la branche qui reçoit. Avec un diff ouvert, le clic montre aussi sa ligne : le
   * commit qu'elle désigne est sélectionné, ce qui ferme le diff.
   */
  function clickSidebarRef(name: string) {
    onrefclick?.(name);
    if (!diffShown) return;
    const tip = repository.refs.find((r) => r.name === name)?.target;
    if (tip === undefined || tip === selected) return;
    if (!repository.commits.some((c) => c.id === tip)) return;
    if (matchesOnly && !resultSet.has(tip)) matchesOnly = false;
    void select(tip);
    reveal = { id: tip };
  }

  /** Refs que désigne le commit du panneau de droite (Checkout de `CommitDetail`). */
  const detailRefs = $derived(
    detail === null ? [] : repository.refs.filter((r) => r.target === detail?.id),
  );
  /** Dernier commit de la branche courante : son message remplit les champs d'Amend. */
  async function lastMessage() {
    if (!current) throw "No commit to amend.";
    return (await loadDetail(current.target)).message;
  }

  /** Amend du message depuis `CommitDetail` : le commit réécrit (nouveau dernier commit du dépôt relu) est ensuite sélectionné. */
  async function amendMessage(summary: string, description: string) {
    await onamendmessage?.(summary, description);
    const id = current?.target ?? lastCommitId;
    if (id) await select(id);
  }

  /** Identité conforme au profil rattaché, pour la ligne sous Commit ; sinon `null` (S-16 : l'état bloqué). */
  const identity = $derived(
    repository.profile?.conform && commitEmail
      ? { profile: repository.profile.name, email: commitEmail }
      : null,
  );
  /** Commits à pousser fautifs : identifiant → champ en cause (le calcul est fait côté Rust). */
  const faults = $derived(
    Object.fromEntries(
      (pushCheck?.commits ?? []).flatMap((c) => (c.fault ? [[c.id, c.fault] as const] : [])),
    ),
  );
  const tracking = $derived(current?.upstream ? current : undefined);

  /** Stash dont la ligne ou le nœud est sélectionné dans le graphe ; sans sélection de stash, Pop prend le dernier. */
  const selectedStash = $derived(
    wipSelected || selected === null
      ? undefined
      : repository.refs.find((r) => r.kind === "stash" && r.target === selected),
  );
  /** Stash impossible sans modification, et sans commit (Git le refuse). */
  const stashReason = $derived(
    repository.commits.length === 0
      ? "No commit yet"
      : (changedFiles ?? 0) === 0
        ? "Nothing to stash."
        : null,
  );
  const popReason = $derived(stashTargets.size === 0 ? "No stash to pop." : null);

  // Des fichiers en conflit apparaissent (Pop ou Apply) : `WorkingChanges` les montre, quelle que soit la sélection.
  let lastConflicts = 0;
  $effect.pre(() => {
    const now = workingTree?.unstaged.filter((f) => f.status === "conflicted").length ?? 0;
    untrack(() => {
      if (now > 0 && lastConflicts === 0 && !wipSelected) selectWip();
      lastConflicts = now;
    });
  });
  const stashTitles = $derived(
    Object.fromEntries(
      repository.refs
        .filter((r) => r.kind === "stash")
        .map((r) => [r.name, repository.commits.find((c) => c.id === r.target)?.summary ?? ""]),
    ),
  );
</script>

<svelte:window {onkeydown} />

<main class="history">
  <header>
    <h1 class="visually-hidden">{repository.name}</h1>
    <Toolbar
      refs={repository.refs}
      onselect={(name) => oncheckout?.(name)}
      onbranch={() => current && startBranch(current.target, "toolbar")}
      {operationBlocked}
      {onreportbug}
    >
      {#snippet repo()}
        <RepoPicker
          {recent}
          current={repository.path}
          currentName={repository.name}
          currentProfile={repository.profile ?? null}
          {profiles}
          {onopen}
          {onchoose}
          {onclone}
          {onswitchprofile}
          {operationBlocked}
        />
      {/snippet}
      {#snippet status()}
        <FetchStatus {lastFetched} offline={fetchOffline} />
        {#if tracking}
          <span class="sync" role="group" aria-label="Ahead and behind">
            <span aria-label="{tracking.ahead} commits ahead">↑{tracking.ahead}</span>
            <span aria-label="{tracking.behind} commits behind">↓{tracking.behind}</span>
          </span>
        {:else if current}
          <span class="sync">Not published</span>
        {/if}
        <ProfileBadge
          profile={repository.profile ?? null}
          {profiles}
          manual={manualProfile}
          onchoose={onchooseprofile}
          onreset={onresetprofile}
          onedit={oneditprofiles}
          onfix={async () => onfixidentity?.()}
          faulty={repository.profile != null && !!pushCheck?.reason}
          {fixingCommits}
          onfixcommits={async () => onfixcommits?.()}
        />
        <ThemeSwitch
          {theme}
          {palettes}
          {halo}
          onchange={onthemechange}
          {onpaletteschange}
          {customPalettes}
          {oneditpalettes}
          {onhalochange}
        />
      {/snippet}
      {#snippet before()}
        <SyncButton
          action={syncAction}
          busy={syncing}
          published={current?.upstream != null}
          {operationBlocked}
          onrun={() => onsync?.()}
          onchoose={onsyncaction}
        />
        <PushButton
          ahead={current?.ahead ?? 0}
          published={current === undefined || current.upstream != null}
          busy={pushing}
          {operationBlocked}
          {blocked}
          noProfile={!repository.profile}
          check={pushCheck}
          {rewrite}
          {forcePhase}
          onforce={() => onforcepush?.()}
          onforceconfirm={() => onconfirmforcepush?.()}
          onforcecancel={() => oncancelforcepush?.()}
          onrun={() => onpush?.()}
          remotes={pushRemotes}
          onchooseremote={(remote) => onpushremote?.(remote)}
          oncancelremote={() => oncancelpushremote?.()}
        />
      {/snippet}
      {#snippet after()}
        <StashButtons
          {stashReason}
          {popReason}
          popName={selectedStash?.name ?? null}
          {operationBlocked}
          onstash={async (message) => onstash?.(message)}
          onpop={async (name) => onpopstash?.(name)}
        />
      {/snippet}
      {#snippet search()}
        <SearchBox
          bind:this={searchBox}
          value={query}
          total={settled.query === "" || settled.query !== query.trim() ? null : results.length}
          position={results.length === 0 ? 0 : active + 1}
          {matchesOnly}
          oninput={typeSearch}
          onnext={() => stepSearch(1)}
          onprevious={() => stepSearch(-1)}
          onmatchesonly={(checked) => (matchesOnly = checked)}
        />
      {/snippet}
    </Toolbar>
  </header>
  <ForcePushWarning text={forceWarning} />

  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
  {#if checkoutNotice}
    <p class="error" role="alert">
      <ErrorDetails text={checkoutNotice} />
    </p>
  {/if}

  <div class="body">
    <BranchSidebar
      refs={repository.refs}
      commits={repository.commits}
      worktrees={repository.worktrees}
      onworktreeopen={operationBlocked ? undefined : onworktreeopen}
      {onworktreecontextmenu}
      {stashTitles}
      collapsed={collapsedFolders}
      ontoggle={ontogglefolder}
      {sectionHeights}
      {collapsedSections}
      {openId}
      {panelCollapsed}
      {onpaneltoggle}
      onheight={onsectionheight}
      {onsectiontoggle}
      onrefclick={clickSidebarRef}
      {selectedRef}
      onrefdblclick={operationBlocked ? undefined : onrefdblclick}
      onrefcontextmenu={fromSidebar}
      {renaming}
      {checkoutStarts}
    />
    <div class="center">
      <!-- Caché sans être démonté ni sorti de la mise en page : il garde son défilement et ses largeurs mesurées. -->
      <div class={["graph-slot", { covered: diffShown }]} data-graph-slot inert={diffShown}>
        <CommitGraph
          commits={graphCommits}
          refs={repository.refs}
          {selected}
          {hiddenColumns}
          {openId}
          savedWidth={graphWidth}
          settled={workingTree !== null}
          onwidth={ongraphwidth}
          {columnWidths}
          {oncolumnwidth}
          onselect={select}
          {onhidecolumns}
          {onrefclick}
          onrefdblclick={operationBlocked ? undefined : onrefdblclick}
          onrefcontextmenu={fromGraph}
          worktrees={repository.worktrees}
          onworktreeopen={operationBlocked ? undefined : onworktreeopen}
          {onworktreecontextmenu}
          {oncommitcontextmenu}
          {inline}
          {faults}
          highlighted={resultSet}
          matchesOnly={matchesOnly && results.length > 0}
          {reveal}
          wip={showWip ? { counts: wipCountsOf } : null}
          {wipSelected}
          onselectwip={selectWip}
          ondeselect={deselect}
        />
      </div>
      {#if diffShown}
        <div class="diff-slot">{@render diffView?.()}</div>
      {/if}
    </div>
    {#if wipSelected}
      <!-- Le panneau tient sa place dès l'ouverture, même avant la lecture de l'arbre : la zone du graphe, mesurée pour sa largeur par défaut, ne rétrécit pas ensuite. -->
      <aside class="panel">
        {#if workingTree}
          <WorkingChanges
            tree={workingTree}
            branch={current?.name ?? null}
            onstageall={() => onstageall?.()}
            onunstageall={() => onunstageall?.()}
            {operationBlocked}
            ondiscardall={() => ondiscardall?.()}
            onopenfile={(group, start) => {
              leaveInline();
              onopenworking?.({ group, files: workingTree?.[group] ?? [], start });
            }}
            openFile={diffShown && openDiff !== null && openDiff.mode !== "commit"
              ? { group: openDiff.mode === "work" ? "unstaged" : "staged", path: openDiff.path }
              : null}
            {onfilecontextmenu}
            oncommit={async (summary, description, amend) =>
              oncommit?.(summary, description, amend)}
            onloadlast={lastMessage}
            canAmend={current !== undefined}
            {identity}
            {blocked}
            {merging}
            noProfile={!repository.profile}
            onfix={async () => onfixidentity?.()}
          />
        {/if}
      </aside>
    {:else if detail}
      {@const shown = detail}
      <aside class="panel">
        {#key shown.id}
          <CommitDetail
            {detail}
            editable={amendable === shown.id}
            onamend={amendMessage}
            {identity}
            {blocked}
            noProfile={!repository.profile}
            onfix={async () => onfixidentity?.()}
            refs={detailRefs}
            {operationBlocked}
            noBranch={current === undefined}
            oncheckout={(name) => oncheckout?.(name)}
            oncreatebranch={(commit) => startBranch(commit, "detail")}
            {oncherrypick}
            {onrevert}
            onopenfile={(start) => {
              leaveInline();
              onopendiff?.({
                commit: shown.id,
                parent: shown.parents[0] ?? null,
                summary: shown.message.trim().split("\n")[0] ?? "",
                files: shown.files,
                start,
              });
            }}
            openFile={diffShown && openDiff?.mode === "commit" ? openDiff.path : null}
          />
        {/key}
      </aside>
    {:else if selected !== null}
      <!-- Détail en cours de lecture : le panneau garde sa place, la zone du graphe ne s'élargit pas puis ne rétrécit pas. -->
      <aside class="panel" aria-busy="true"></aside>
    {/if}
  </div>
</main>

<style>
  .history {
    display: flex;
    flex-direction: column;
    height: calc(100vh - var(--banner-h, 0px));
    background: var(--surface);
    color: var(--ink);
  }

  header {
    padding: 12px 16px;
    background: var(--surface-raised);
    border-bottom: 1px solid var(--border);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .error {
    margin: 8px 16px 0;
    padding: 8px 12px;
    border: 1px solid var(--danger);
    border-radius: 6px;
    color: var(--danger);
  }

  /* Avance / retard (« ↑2 ↓3 ») ou « Not published », en ligne 1 de la `Toolbar`. */
  .sync {
    display: inline-flex;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }

  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  /* Zone du graphe, qu'occupe aussi `DiffView` : jamais élargie par son contenu. */
  .center {
    position: relative;
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  .graph-slot {
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  /* `visibility`, pas `display` : un élément retiré de la mise en page perd sa position de défilement. */
  .graph-slot.covered {
    visibility: hidden;
  }

  .diff-slot {
    position: absolute;
    inset: 0;
  }

  .panel {
    flex: none;
    width: 340px;
    min-height: 0;
  }
</style>
