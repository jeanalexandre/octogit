# ConflictResolver

> Détail extrait de `ux.md` (section « Écrans ») le 06/11/2026, amendé le 28/11/2026. Couleurs : `ux/tokens.md`.

- **Ouverture** : automatique pour une opération lancée dans Octogit ; par Resolve de `OperationBanner` pour une opération trouvée au terminal ou après Back to graph
- **Contenu et actions** : Fichiers en trois groupes (« Conflicted · n », « Resolved · n », « Auto-merged · n ») ; `ConflictPane` ; Take this block, Take all ours / theirs, « Conflict i / n », éditer, Mark as resolved, Continue (Done pour un Pop ou un Apply), Abort, Back to graph (Échap) ; Open in external editor (application par défaut de macOS, aucun réglage d'éditeur)
- **États** (28/11/2026) : à résoudre (Mark as resolved désactivé tant qu'un marqueur reste : atténué, sans infobulle, le décompte « Block 1 resolved · Block 2 to do » seul ; Continue désactivé tant qu'un fichier reste dans Conflicted : atténué, sans texte ajouté, infobulle « 2 files still conflicted. », « 1 file still conflicted. » au singulier) · tout résolu (« ✓ n resolved · m auto-merged », Continue actif) · Continue refusé par Git (`Toast` d'erreur « Continue failed. » et « Repository left as is. Resolve, then Continue again. », « Details » : sortie brute de Git ; aucune ligne dans l'écran) · erreur de Abort, Done, Mark as resolved, Keep ours, Keep theirs ou Delete (`Toast` d'erreur, « Details ») · confirmation d'Abort si une résolution est faite (« Abort rebase? 2 resolved files will be lost. ») · conflit de Pop ou d'Apply (Done et Abort ; Done désactivé comme Continue, même infobulle, même sur un dépôt non conforme) · non conforme ou « No profile » (Continue désactivé d'emblée, atténué, infobulle courte « Identity does not match profile Work. » ou « No profile », sans bloc « Expected / Found in .git/config » ; si un fichier reste aussi dans Conflicted, la raison d'identité seule, puis « n files still conflicted. » une fois l'identité corrigée, J-13). Aucun `Toast` de succès pour Continue, Abort, Done, Mark as resolved, Keep ours, Keep theirs, Delete, ni à l'arrêt sur un conflit
- **Maquette** : `ux/maquettes/conflict-resolver.html`

## Composants
| Composant | Rôle | Écrans | Variantes et états |
|---|---|---|---|
| `ConflictPane` | Nous / eux / résultat | ConflictResolver | à résoudre · résolu · non fusionnable (binaire, supprimé d'un côté, renommé : Keep ours, Keep theirs, Delete si un côté l'a supprimé ; pas de résultat éditable) |
