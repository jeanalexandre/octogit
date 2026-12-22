# Revue S-119 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm e2e e2e/no-text-selection.spec.ts` | ✅ 14 passés |
| Mutation 1, hors dépôt, copie dans le scratchpad : `user-select: none` retiré de `html, body` | ✅ 10 échecs sur 14. Les 4 tests CA-24 échouent (sélection de lignes, de noms de branche). Les 5 tests CA-25 échouent (double clic, Cmd+A). Un test CA-26 échoue sur la valeur calculée de `userSelect`. |
| Mutation 2, hors dépôt : exceptions de `CommitDetail`, `DiffView` et `ConflictPane` neutralisées | ✅ 2 échecs sur les 5 tests CA-26. Ce sont `CommitDetail` et diff d'une part, Ours et Theirs de l'autre. |

Les 14 tests ont aussi passé sur le code livré. Je n'ai relancé aucune autre suite, conformément à la consigne.

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| organiser-l-espace CA-24 | couvert | `e2e/no-text-selection.spec.ts:72` et `:111`, aux deux tailles. Les tests échouent sans la règle globale (mutation 1). Ils passaient déjà avant la story, mais ils prouvent bien le critère : ils redeviennent rouges si la règle disparaît. |
| organiser-l-espace CA-25 | couvert | `:143`, `:180`, `:200`, `:227`, `:251`. Rouges en mutation 1. Le checkout par double clic est vérifié dans `:180` : `git branch --show-current` change. |
| organiser-l-espace CA-26 | couvert | `:280`, `:299`, `:315`, `:331`, `:379`. Les tests `CommitDetail`, diff, Ours et Theirs sont rouges en mutation 2. Les champs de saisie sont verts : voir le point 1 des problèmes. |

## Interface
Je n'ai pas pris de captures. La story n'ajoute aucun rendu visible : aucun élément, aucune couleur ni forme n'est ajouté ou modifié, et l'effet est mesuré par `getSelection` et `getComputedStyle`. Je n'ai pas vérifié non plus le thème clair ou sombre, ni le rendu aux deux tailles autrement que par les tests. L'accessibilité (focus, libellés) est inchangée dans le diff.

| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History, Welcome, ProfileSettings, dialogue, InteractiveRebase, ConflictResolver, DiffView · 1500×900 et 1280×720 | conforme au principe d'interaction 6 (mesuré par e2e) | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/app.css:35-40` ; `e2e/no-text-selection.spec.ts:280-329` | L'exception `input, textarea, [contenteditable]` n'est prouvée par aucun test. Chromium rend les champs sélectionnables même sous `user-select: none`, donc les tests CA-26 des champs passent avec ou sans la règle. Elle ne sert que sous WebKit (Tauri macOS), que l'e2e ne couvre pas. Le critère est tenu, mais seule une vérification manuelle le prouve. | Une vérification manuelle sous `pnpm tauri dev` : sélection et copie dans Summary, Description, `SearchBox`, champs de `ProfileSettings` et Result. |

## Pour l'humain
- **à décider** : vérifier à la main sous `pnpm tauri dev` (WebKit) que les champs de saisie restent éditables et sélectionnables. À ajouter à `notes-production.md`. Il en va de même pour le double clic de checkout et pour Cmd+C sur le message de `CommitDetail`, sur un diff, sur Ours et sur Theirs. L'e2e ne tourne que sous Chromium.
