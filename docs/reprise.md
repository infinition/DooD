# État de livraison 0.2.3

État vérifié le 28 décembre 2026 sur la branche locale `main` de `~/Coding/Doodarium`. Consulter la [roadmap](../ROADMAP.md) et la [documentation du moteur](runtime.md).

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

## Points ouverts pour les prochaines itérations

- Validation avec clés API, OAuth et autres modèles locaux (texte, outils, annulation, expiration d’accès).
- Isolation système des commandes shell et tests sur réveil après veille macOS prolongée.
- Enrichissement des lieux, variantes d’avatar et connecteurs MCP HTTP authentifiés.
