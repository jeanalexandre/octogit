**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/Toast.test.ts src/lib/styles/contrast.test.ts src/App.busy.test.ts` | ✅ 93 tests passent |
| `pnpm e2e e2e/toast.spec.ts e2e/pull.spec.ts` | ✅ 20 tests passent |
| Captures Playwright jetables | ✅ 30 captures ouvertes (le script a démarré `pnpm dev:web` et l'a arrêté dans son `finally`) |

## Critères d'acceptation
Tests sans rouge probant jugés : `Toast.test.ts` lit le DOM réel (`data-type`, classe `lucide-*`, `width`, `height`, `stroke-width`, `fill`, présence de `.bar`) et le CSS par regex sur la source de `Toast.svelte` ; un mauvais type, icône, trait ou token ferait échouer ces tests.

| Critère | Statut | Preuve |
|---|---|---|
| suivre-les-resultats CA-4 | couvert | `Toast.test.ts` : hors ligne encore là à 12 s puis 600 s, fermeture par bouton, Échap ou « Dismiss all » ; jamais retiré par la limite, annonce `assertive`, fusion par type. |
| suivre-les-resultats CA-18 | couvert | `Toast.test.ts` (4 types), `e2e/toast.spec.ts:39-50`, captures. |
| suivre-les-resultats CA-19 | couvert | `Toast.test.ts` : 4 classes d'icône distinctes ; captures en niveaux de gris. |
| choisir-l-apparence CA-20 | couvert | `Toast.test.ts` : 16 px, trait 1,8, `fill="none"`. |
| choisir-l-apparence CA-22 | couvert | `Toast.test.ts` ; captures des quatre combinaisons. |
| choisir-l-apparence CA-23 | couvert | `contrast.test.ts:139-148` : `success`, `warning`, `muted`, `danger` à 3:1 sur `surface-raised`. |
| synchroniser CA-29 | couvert | `App.busy.test.ts`, `e2e/toast.spec.ts`, `e2e/pull.spec.ts`, `App.svelte:1286`. |

## Interface
Conforme à `ux.md` et à la maquette sur `History` (succès, neutre sans barre, erreur avec « Details », pile mêlée), aux trois tailles, aux quatre combinaisons, en niveaux de gris. Hors ligne et « Dismiss all » non capturés (aucun émetteur avant S-103) : couverts au Vitest.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/toasts.svelte.ts` (en-tête), `src/lib/components/ToastLayer.svelte` (commentaires) | Les commentaires parlent encore de « `Toast` simple » et « `Toast` d'erreur ». | Parler de succès, neutre, refus ou erreur, hors ligne. |
| 2 | mineur | `README.md:110` | « Un `Toast` quatre types » : il manque « a ». | Corriger la phrase. |
| 3 | mineur | `notes-production.md:25` | Une ligne vide ajoutée sans rapport avec la story. | La retirer. |

## Pour l'humain
RAS
