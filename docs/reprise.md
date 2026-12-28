# État de livraison 0.2.1

État vérifié le 28 décembre 2026 sur la branche locale `main` de `~/Coding/Doodarium`. Consulter la [roadmap](../ROADMAP.md) et la [documentation du moteur](runtime.md).

## Réalisé et vérifié en 0.2.1

- **Décors et animaux des Pods** : téléviseur CRT déplaçable avec flux réel des missions (Pods et DoodMeet, persistance et suppression mémorisée `noScreen`), lézard, méduse et mini-robot animés, pelages réellement unis (dont chat et chien noirs `#16161d`), queues orientées (animaux et Forge), tapis au sol, réfrigérateur ancré, cuisinière, tapis de sport, sac de frappe, répliques variées sans répétition consécutive et parité EN/FR.
- **Moteur Rust et autonomie** : budgets jetons/appels, journalisation SQLite des interruptions avec indicateur `safeToResume`, mémoire hybride locale (FTS5 + similarité de mots et de trigrammes sur 128 dimensions, contradictions automatiques, correction en place, consolidation au lancement), worktrees Git isolés avec revue et fusion `--no-ff` protégée, client MCP stdio local facultatif à la demande avec liste blanche par Dood, et réactions des Doods dans leur Pod lors des appels d’outils réels.
- **Mémoire et contexte**. Le [moteur](runtime.md#continuité-des-conversations) combine cinq couches et un curateur local. Le résumé évolutif référence le fil. Les tours refusés pour dépassement de contexte peuvent reprendre sans rejouer les outils.
- **Bibliothèque**. `DocumentIndex.swift`, `DocumentReader.swift`, `DocumentLibrary.swift` et `Web/documents.js` forment un moteur indépendant. L’utilisateur choisit des dossiers depuis le profil de chaque Dood. Les fichiers d’origine restent intacts. Le renouvellement est manuel.
- **Veilles**. `Monitor.swift` stocke des empreintes et signale les transitions sans solliciter un modèle. L’application continue de tourner dans la barre des menus quand la fenêtre se ferme.
- **Interface**. Le mot-symbole `Web/dood.webp` remplace le couple icône et titre du studio. Le profil de l’utilisateur et les récits fictifs sont à l’étude.
- **Vérification**. 56 tests Node, 31 tests Swift et 7 tests Rust. Le scénario de 1 000 messages recharge le fil et vérifie une correction. Le test de 10 000 références synthétiques est lexical. Les tests de similarité sémantique, PDF, sous-titres, suppression et isolation utilisent des exemples distincts. Aucune bibliothèque privée n’a été importée.

## Points ouverts pour les prochaines itérations

- Validation réelle avec clés API, OAuth et modèles locaux (texte, outils, annulation, expiration d’accès).
- Isolation système des commandes shell et tests sur réveil après veille macOS prolongée.
- Enrichissement des lieux, variantes d’avatar et connecteurs MCP HTTP authentifiés.
