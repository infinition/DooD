# État de livraison 0.2.0

État vérifié le 28 décembre 2026 sur la branche locale `main` de `~/Coding/Doodarium`. Consulter la [roadmap](../ROADMAP.md) et la [documentation du moteur](runtime.md).

## Réalisé et vérifié en 0.2.0

- **Décors et animaux des Pods** : téléviseur CRT déplaçable avec flux réel des missions (Pods et DoodMeet, persistance et suppression mémorisée `noScreen`), lézard, méduse et mini-robot animés, pelages réellement unis (dont chat et chien noirs `#16161d`), queues orientées (animaux et Forge), tapis au sol, réfrigérateur ancré, cuisinière, tapis de sport, sac de frappe, répliques variées sans répétition consécutive et parité EN/FR.
- **Moteur Rust et autonomie** : budgets jetons/appels, journalisation SQLite des interruptions avec indicateur `safeToResume`, mémoire hybride locale (FTS5 + similarité de mots et de trigrammes sur 128 dimensions, contradictions automatiques, correction en place, consolidation au lancement), worktrees Git isolés avec revue et fusion `--no-ff` protégée, client MCP stdio local facultatif à la demande avec liste blanche par Dood, et réactions des Doods dans leur Pod lors des appels d’outils réels.
- **Suite automatisée** : 51 tests Node, 25 tests Swift et 6 tests Rust (82 tests réussis au commit fonctionnel `03336f1`), incluant recherche longue (`research_mode`, `finding` anti-compaction, `web_discover` multi-canaux Wayback/sitemap/`crt.sh`/`ext`, `web_fetch` paginé/`focus`/`probe`/PDF/fallback JS, `web_search` par domaines), 10 skills réécrites pour Dood, OCR/documents, isolation shell `sandbox-exec`, purge Undo, MCP stdio, worktrees Git et mémoire sémantique.

## Reprendre le chantier des conversations longues

Le [fonctionnement du contexte](runtime.md#continuité-des-conversations) distingue l’historique affiché, les souvenirs et les données de travail d’un tour. Le modèle reçoit une fenêtre de 16 messages récents. La compaction Rust agit seulement sur ce qui a déjà été sélectionné.

**Constat reproduit le 28 décembre.** Sur un fil synthétique de 100 messages courts, avec rappel vide, moteur Rust réel et fournisseur simulé, la première requête contenait le contexte système puis les messages 85 à 100. Un terme unique du message 2 était absent. Un appel explicite à `session_search` l’a retrouvé. Cette vérification ponctuelle est distincte des 82 tests.

**Proposition à évaluer.** Avant que les décisions importantes sortent de la fenêtre, conserver un résumé progressif propre à chaque fil. Y rattacher les objectifs, corrections, contraintes et tâches ouvertes aux messages sources. Ne rien conserver des discussions temporaires. Vérifier la suppression, la confidentialité en groupe et le coût avec un petit modèle local. Voir [P3 de la roadmap](../ROADMAP.md#p3-souvenirs).

## Points ouverts pour les prochaines itérations

- Validation réelle avec clés API, OAuth et modèles locaux (texte, outils, annulation, expiration d’accès).
- Isolation système des commandes shell et tests sur réveil après veille macOS prolongée.
- Enrichissement des lieux, variantes d’avatar et connecteurs MCP HTTP authentifiés.
