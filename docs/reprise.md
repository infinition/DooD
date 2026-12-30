# Reprise du développement

**0.3.5, build 14.** Voir le [suivi](../ROADMAP.md) et le [guide](../README.md#francais). Les profils existants gardent leur équipe. Relancer la visite de Miro depuis la Doodpédia. Ne pas confondre le DMG généré avec une installation dans Applications. Les données SQLite évoluent par ajout de tables, sans reconstruction obligatoire. Les essais prolongés et sur fournisseurs distants restent à faire.

**0.3.4, build 13, 30 décembre 2026.** Le correctif local `fe098b2` reprend la requête interrompue au réveil, y compris quand le modèle de secours est actif. Les [tests et limites](runtime.md) couvrent la veille simulée, la conservation des résultats d’outils et l’arrêt manuel. La prochaine validation porte sur une veille prolongée réelle, sans rejouer les anciennes missions. Application signée et image disque vérifiée localement.

**Point de reprise du 30 décembre 2026 (`d3a5297`).** `/Applications/Dood.app` recompilé, signé, installé et relancé. 103 tests Node, 68 tests Swift (1 ignoré) et 8 tests Rust réussis. Parité EN/FR sur 1 667 clés. Aucun push distant.

- **GitHub natif étendu** (`Sources/Dood/RepositoryAPI.swift`, `Sources/Dood/main.swift`, `Web/agent.js`, `Web/sessions.js`) : `push_branch` via `gh auth git-credential`, `create_branch`, `put_file`, `list_branches`, `get_file`. Trois niveaux d'accord (`write`, `push_main`, `merge`) et portée équipe (`*|<repo>|<niveau>`) pour tous les Doods actuels et futurs.
- **OAuth et modèle de secours** (`Sources/Dood/ProviderAuth.swift`, `Web/agent.js`, `Web/app.js`, `Web/inbox.js`) : découverte dynamique Codex/xAI/API avec tri par visibilité et priorité, sélecteurs natifs `<select>` et réglage dédié `ai.fallbackModel`.
- **Mémoire 3 niveaux et curateur** (`Sources/Dood/MemoryStore.swift`, `Web/curator.js`, `Web/app.js`, `Web/inbox.js`) : `core` permanent, `hot` plafonné par curseur (10 à 100 faits), `archive` SQL à la demande, curateur quotidien et bouton `Forcer le curateur` dans Réglages > Général.
- **Parallélisme, rattrapage et sobriété** (`Web/agent.js`, `Web/schedule.js`, `engine/src/main.rs`, `Sources/Dood/DesktopWidget.swift`, `Sources/Dood/Edge.swift`) : fils parallèles avec pilotage en cours de tour (`steer`), rattrapage 12 h avec garde de proximité de récurrence, Tribus glisser-déposer, bord d'écran positionnable/transparent, taille 25 % du Dood de bureau et audit CPU/veille.

### Archive du point 0.3.3 (29 décembre 2026)

**Point de reprise du 29 décembre 2026.** Build 12 installé et relancé, signature et empreinte de l’image disque vérifiées. La [roadmap](../ROADMAP.md) suit les étapes. Aucun push.

- Comparer `refreshInbox`, `refreshProfile(true)` et `render` dans `Web/inbox.js` et `Web/app.js`. Les onglets ne doivent jamais recréer les messages. `reading.batch` limite le rendu initial aux 18 derniers messages avec un plafond de 48 entrées. `reading.earlier` ajoute les messages précédents. Le fil en mémoire reste entier. Refaire le test de retour avec un historique réel, plusieurs pièces jointes et des tableaux longs.
- `DesktopPetMotion.swift`, `PetPhysics.swift`, `desktopPet.js` pilotent le compagnon. Aucun enregistrement d’écran.
- `RepositoryAPI.swift` limite les opérations du client GitHub aux routes prévues. `Monitor.swift` compare les 30 derniers tickets et PR modifiés. Le modèle ne voit pas le jeton. L’autorisation durable se donne sur la première demande via macOS. Les droits d’écriture et de fusion sont séparés.
- `ChatAttachment.swift` et `Web/chatFiles.js` limitent les pièces jointes au tour courant. Tests de `ChatTerminal.swift`, `HTMLPreview.swift` et `LineDelta.swift` réussis avec `swift test --filter CodeActionsTests`.
- `Web/desktopPet.js` mesure le dessin au changement de personnage ou de taille. Le déplacement natif du panneau gère la gravité. Éviter les sauts de hauteur fixe dans le SVG. Vérifier manuellement les changements de bureau sur plusieurs moniteurs.
- 152 tests réussis, dont le test du modèle local. Le binaire installé dans `/Applications/Dood.app` correspond à `dist/Dood.app`. Les écritures et les fusions GitHub n’ont pas été exercées sur un dépôt distant.


Le [suivi des demandes](../ROADMAP.md#suivi-des-demandes) distingue le travail livré des validations restantes. Les [tests du moteur](runtime.md#vérification) précisent les commandes. Les notes 0.2.3 ci-dessous décrivent la version précédente.

## Repères pour reprendre

- **Monde**. Examiner `Web/furnish.js`, `Web/recap.js`, `Web/sky.js` et `Web/sound.js`. Les objets du Pod actif restent dans `bot.items`. Les autres décors utilisent `bot.layouts`. Les lieux collectifs utilisent `state.sharedLayouts`. Tester un changement de biome et un aller-retour par le planning.
- **Échanges**. `Web/meetings.js` et `Sources/Dood/MeetingArchive.swift` conservent les échanges DoodMeet dans `meetings.sqlite` quand l’option est active. La relecture est locale. Le journal des répliques des décors reste temporaire.
- **Sauvegarde**. Une action de décor utilise `saveScene()` sans les fils. Une modification de conversation utilise `save()`. `StudioSnapshot.swift` réassemble le fichier complet avant écriture atomique sur une file série. Conserver cette distinction pour éviter les saccades sur les gros historiques.
- **Bureau**. Le personnage détaché passe par `PetPanel` dans `main.swift`. Son champ de conversation passe par `Edge.swift`. Le widget du terrarium reste indépendant. Les tailles dépendent de `PetSize.swift` et de la taille de la vue WebKit. `LoginItem.swift` lit le statut de `SMAppService.mainApp` sans le dupliquer dans le fichier de sauvegarde.
- **Bibliothèque**. La carte et les fiches de conversation partagent le même index. Vérifier les droits par Dood et par fournisseur avant tout changement des recherches ou des pièces jointes.

## Réalisé et vérifié en 0.2.3

- **Fil**. Trois missions en priorité dans Activité. Réglages repliés sous Modèle et outils. Le résumé du fil affiche trois points récents et écarte les interruptions techniques. Les messages restent dans la conversation.
- **Bibliothèque**. Une recherche privée peut proposer un envoi unique, une autorisation persistante ou un refus pour le modèle choisi. La commande `/docs` reste locale.
- **Boucle**. Les données de continuation du fournisseur restent en mémoire native pendant le tour. Vérification avec un transport simulé, sans nouvelle exécution de la mission distante.
- **Pods**. Six scènes panoramiques, quatre jeux à deux, histoires de Nimbo en contexte, poirier, poire, gamelle, table et arbre à chat. Le placement simule une chute et des surfaces prédéfinies. Les compagnons peuvent grimper sur un meuble ou sur leur Dood.
- **Forge**. Crayon continu, lissage par tracé, stabilisateur ajustable et gomme. La gomme découpe les traits ouverts et retire les formes pleines en entier.
- **Outils**. `mcp_resources` valide les permissions et vérifie que le serveur publie bien la ressource textuelle. Quatre procédures supplémentaires couvrent l’analyse d’articles, la revue de modifications, la cartographie du code et les tests avant implémentation.


- **Décors et animaux des Pods** : téléviseur CRT déplaçable avec flux réel des missions (Pods et DoodMeet, persistance et suppression mémorisée `noScreen`), lézard, méduse et mini-robot animés, pelages réellement unis (dont chat et chien noirs `#16161d`), queues orientées (animaux et Forge), tapis au sol, réfrigérateur ancré, cuisinière, tapis de sport, sac de frappe, répliques variées sans répétition consécutive et parité EN/FR.
- **Moteur Rust et autonomie** : budgets jetons/appels, journalisation SQLite des interruptions avec indicateur `safeToResume`, mémoire hybride locale (FTS5 + similarité de mots et de trigrammes sur 128 dimensions, contradictions automatiques, correction en place, consolidation au lancement), worktrees Git isolés avec revue et fusion `--no-ff` protégée, client MCP stdio local facultatif à la demande avec liste blanche par Dood, et réactions des Doods dans leur Pod lors des appels d’outils réels.
- **Mémoire et contexte**. Le [moteur](runtime.md#continuité-des-conversations) combine cinq couches et un curateur local. Le résumé évolutif référence le fil. Les tours refusés pour dépassement de contexte peuvent reprendre sans rejouer les outils.
- **Bibliothèque**. `DocumentIndex.swift`, `DocumentReader.swift`, `DocumentLibrary.swift` et `Web/documents.js` forment un moteur indépendant. L’utilisateur choisit des dossiers depuis le profil de chaque Dood. Les fichiers d’origine restent intacts. L’actualisation se fait manuellement ou sur événement macOS avec activation par dossier.
- **Veilles**. `Monitor.swift` stocke des empreintes et signale les transitions sans solliciter un modèle. L’application continue de tourner dans la barre des menus quand la fenêtre se ferme.
- **Interface**. Le mot-symbole `Web/dood.webp` remplace le couple icône et titre du studio. Le profil local et le partage par Dood vivent dans `Web/identity.js`. Les récits hors ligne de Nimbo ont leur propre journal dans `Web/tales.js`.
- Le partage et le suivi se trouvent dans **Réglages > Général > Bibliothèque locale**. Chaque dossier possède un seul index. Les accès par Dood et les autorisations distantes sont distincts. La commande `/docs` force la recherche locale. Les questions documentaires personnelles reconnues en groupe passent par l’intersection des droits sans outil système ni modèle.
- Les 66 tests Node, 36 tests Swift et 7 tests Rust incluent une vérification facultative avec Ollama et un scénario de 1 000 messages. Le test de 10 000 fichiers synthétiques a été exécuté avec les vecteurs. Voir les [mesures](runtime.md#verification).
