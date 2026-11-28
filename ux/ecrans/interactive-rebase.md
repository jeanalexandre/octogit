# InteractiveRebase

> Détail extrait de `ux.md` (section « Écrans ») le 06/11/2026, amendé le 28/11/2026. Couleurs : `ux/tokens.md`.

- **Contenu et actions** : Ouvert par « Interactive rebase from here » : commit cliqué inclus, base = son parent ; titre : branche courante et SHA abrégé de la base. `RebaseTodoList` (plus ancien en haut), aperçu avant / après (« Before · n commits », « After · m commits »), alerte « 2 commits already pushed to origin/feature/profiles: a force push will be needed. » ; Reset, Cancel, Back to graph (Échap), Start rebase
- **Clavier** : ↑ ↓ sélectionnent ; Alt+↑ ↓ ou les boutons ↑ ↓ de la ligne déplacent ; p r s f d choisissent l'action ; pas de glisser-déposer
- **États** (28/11/2026) : composition (alerte « déjà poussé » et aperçu dans l'écran, avant le lancement) · Start rebase désactivé (atténué, sans texte ajouté, raison en infobulle au survol et au focus clavier : « A squash or fixup cannot be the first line. » ; « A message is empty. » pour un message de reword ou de squash vide, décision de l'humain du 28/11/2026) · refus de lancement en `Toast`, sans « Details », jusqu'à fermeture, aucune ligne de message dans l'écran (modifications non commitées : « Commit or stash your changes before rebasing. » ; plage avec merge : « Range contains a merge commit (c41d8e0). Choose a later starting commit. ») ; erreur de Git : `Toast` avec « Details » · entrée désactivée (HEAD détachée : « No current branch. » ; commit racine : « Root commit cannot be rebased. » ; raison en infobulle) · non conforme ou « No profile » (entrée et Start rebase actifs ; refus au geste en `Toast` « Identity does not match profile Work. » ou « No profile », sans « Details », seul `Toast` du geste, avant les deux refus ci-dessus ; aucune ligne dans l'écran, J-13) · en cours (« Rebase in progress », étape « i / n », Continue et Abort) · conflit · terminé (ligne « ✓ Rebase complete · n → m commits. » dans l'écran, aucun `Toast`, Force push proposé)
- **Maquette** : `ux/maquettes/interactive-rebase.html`

## Composants
| Composant | Rôle | Écrans | Variantes et états |
|---|---|---|---|
| `RebaseTodoList` | Actions du rebase | InteractiveRebase | pick · reword (« New message ») · squash (messages combinés éditables, indenté) · fixup (indenté) · drop (résumé barré) |
