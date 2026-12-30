# Spec : Signaler un bug

> Fichier : `docs/specs/signaler-un-bug.md`. Écrit à partir de l'issue #29.

## Objectif
Je rencontre un bug dans Octogit. Sans quitter l'application, je le décris dans un dialogue, puis je le retrouve dans une issue GitHub pré-remplie avec la version installée et mon système, que je relis et envoie moi-même. L'humain qualifie ensuite le signalement.
- Jobs servis : J-22

## Périmètre
- **Inclus :** `ReportBugDialog`, ouvert par l'icône « Report a bug » de la ligne 1 de la `Toolbar` et par l'entrée « Report a Bug… » du menu de l'application ; titre et trois textes obligatoires, version et système en lecture seule, avertissement sur la publicité de l'issue ; ouverture dans le navigateur par défaut de la page de nouvelle issue de `jeanalexandre/octogit`, pré-remplie sur le formulaire « Signaler un bug » (`.github/ISSUE_TEMPLATE/signaler-un-bug.yml`), sans appel à l'API GitHub, sans jeton ni compte dans Octogit.
- **Exclu :**
  - Création directe de l'issue par Octogit, jeton GitHub livré dans l'application, serveur relais.
  - Captures d'écran, journaux et sortie de Git joints automatiquement ; bouton de signalement dans un `Toast` d'erreur ; rapport automatique après un plantage.
  - Qualification du signalement et passage à `ready` : faits par l'humain sur GitHub.

## Critères d'acceptation
- **CA-1** : `ReportBugDialog` s'ouvre par une icône seule (insecte, infobulle « Report a bug ») à droite de la ligne 1 de la `Toolbar`, après `ThemeSwitch`, et par l'entrée « Report a Bug… » du menu de l'application, à côté de « About Octogit » (macOS : menu Octogit ; Windows et Linux : menu Help). Le menu l'ouvre aussi depuis `Welcome`, qui n'a pas de `Toolbar`.
- **CA-2** : Le dialogue contient quatre champs obligatoires : « Title », « Steps to reproduce », « What happened », « What was expected ». Il affiche en lecture seule la version installée, la même que dans `AboutDialog`, et le système avec sa version (« macOS 15.2 », « Windows 11 23H2 (build 22631) », « Ubuntu 22.04.4 LTS » ; le nom seul du système si sa version est illisible).
- **CA-3** : Le dialogue annonce que l'issue sera publique et qu'un compte GitHub est nécessaire pour l'envoyer. Il invite à ne pas y mettre de nom de client, d'adresse e-mail ni de chemin.
- **CA-4** : Tant qu'un champ obligatoire est vide ou ne contient que des espaces, « Continue on GitHub » est désactivé (atténué, toujours atteignable au clavier), avec une seule raison en infobulle, au survol et au focus clavier : celle du premier champ manquant, dans l'ordre « Enter a title. », « Enter the steps to reproduce. », « Enter what happened. », « Enter what was expected. ».
- **CA-5** : « Continue on GitHub » ouvre dans le navigateur par défaut la page de nouvelle issue de `jeanalexandre/octogit`, sur le formulaire « Signaler un bug », avec le titre, les trois textes, la version et le système déjà remplis. Accents, retours à la ligne, `&`, `#` et `%` sont conservés. Octogit ne crée pas l'issue : la personne la relit et l'envoie sur GitHub.
- **CA-6** : L'adresse ouverte ne contient que le formulaire, le titre, les trois textes tels que saisis, la version et le système. Octogit n'y ajoute ni chemin, ni nom de dépôt ou de branche, ni profil, ni adresse e-mail, ni clé ; toute autre adresse est refusée sans rien ouvrir.
- **CA-7** : Si l'adresse dépasse 8 000 caractères une fois encodée, « Continue on GitHub » est désactivé, avec la raison « The report is too long. » en infobulle. Rien n'est tronqué en silence.
- **CA-8** : Page ouverte : le dialogue se ferme et ses champs sont vidés. Échec de l'ouverture : le dialogue reste ouvert avec les textes saisis, le message brut du système et un bouton Copy qui copie l'adresse.
- **CA-9** : Échap et Cancel ferment le dialogue sans rien ouvrir. Les textes saisis sont retrouvés à la réouverture tant qu'Octogit n'est pas quitté ; ils ne sont pas écrits sur le disque.
- **CA-10** : Le dépôt contient le formulaire d'issue GitHub « Signaler un bug » (`.github/ISSUE_TEMPLATE/signaler-un-bug.yml`), en français : « Reproduire », « Constaté », « Attendu », « Version d'Octogit », « Système », tous obligatoires, d'`id` `steps`, `actual`, `expected`, `version`, `system`. Ses labels sont exactement `bug` et `needs-decision` : ils viennent du formulaire, GitHub ignorant les labels passés dans l'adresse par une personne sans droits sur le dépôt. Un test vérifie que les champs remplis par Octogit existent dans ce fichier et que ses labels sont exactement ceux-là.

## Interface
- Textes de l'interface en anglais ; formulaire GitHub en français.
- Détail de `ReportBugDialog` : `docs/ux/ecrans/dialogues.md` ; icône de la `Toolbar` : `docs/ux/ecrans/communs.md`.

## Vérification manuelle
- L'entrée « Report a Bug… » du menu natif, sur chacun des trois systèmes : les tests automatiques émettent l'événement du menu sans l'afficher.
- Le pré-remplissage réel de la page de GitHub : aucun test n'appelle GitHub, les tests vérifient l'adresse transmise à l'ouvreur.
