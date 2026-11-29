# Revue S-78 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur les 8 fichiers de la story (`Toolbar`, `SyncButton`, `PushButton`, `StashButtons`, `OperationBlocked`, `History`, `App.busy`, `typography`) | ✅ 196 tests passés |
| `pnpm e2e` sur `toolbar`, `contrast`, `button-icons`, `busy-buttons`, `sync`, `push`, `stash`, `branch`, `appearance`, `fetch`, `offline`, `force-push`, `keyboard` | ✅ 174 passés (4,2 min), aucun instable |
| Captures Playwright (script jetable hors dépôt) : 1500×900, 1280×720, 1920×1080 ; sombre et clair ; menu du chevron ; Pull sur branche non publiée avec infobulle | ✅ vues |

Le `pnpm e2e` complet n'a pas été relancé, comme décidé au passage 1.

## Critères d'acceptation
Tous couverts : synchroniser CA-1, CA-2, CA-11, CA-12, CA-26 ; explorer-l-historique CA-10, CA-11 ; préparer-un-commit CA-32, CA-34 ; apparence CA-8, CA-15, CA-17, CA-20 et CA-21 (cinq carrés), CA-24. Hors périmètre : CA-19 et parties `ThemeSwitch` / loupe de CA-20 et CA-21 (S-79, décision 1a) ; point `danger` de Push bloqué (S-80).

## Interface
Conforme à `ux.md` aux trois tailles (1500×900, 1920×1080, 1280×720), sombre et clair, chevron ouvert, branche non publiée. Aucun écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/StashButtons.svelte:119` | Pop n'a plus l'indice « Pop stash@{n} » / « Pop the last stash », qui était en `title` quand le bouton est actif. Aucun critère ne le demande. | Facultatif : le rétablir en infobulle `role="tooltip"`. |

## Pour l'humain
- **pour information** : fichier jetable hors dépôt `/Users/jaja/Dev/Perso/octogit-wt/wait-e2e.mjs`, à supprimer.
- **pour information** : `e2e/reset.spec.ts` et `e2e/panel.spec.ts` adaptés ; le menu contextuel de `RefContextMenu` dépasse de la fenêtre à 1280×720 (défaut préexistant, hors story, contourné par les e2e).
