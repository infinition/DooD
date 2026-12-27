# État de livraison 0.2.0

État vérifié le 27 décembre 2026 sur la branche locale `main` de `~/Coding/Doodarium`. Consulter la [roadmap](../ROADMAP.md) et la [documentation du moteur](runtime.md).

## Réalisé et vérifié en 0.2.0

- **Décors et animaux des Pods** : téléviseur CRT déplaçable avec flux réel des missions (Pods et DoodMeet, persistance et suppression mémorisée `noScreen`), lézard, méduse et mini-robot animés, pelages réellement unis (dont chat et chien noirs `#16161d`), queues orientées (animaux et Forge), tapis au sol, réfrigérateur ancré, cuisinière, tapis de sport, sac de frappe, répliques variées sans répétition consécutive et parité EN/FR.
- **Moteur Rust et autonomie** : budgets jetons/appels, journalisation SQLite des interruptions avec indicateur `safeToResume`, mémoire hybride locale (FTS5 + vecteurs sémantiques 128D, contradictions automatiques, correction en place, consolidation au lancement), worktrees Git isolés avec revue et fusion `--no-ff` protégée, client MCP stdio local facultatif à la demande avec liste blanche par Dood, et réactions des Doods dans leur Pod lors des appels d’outils réels.
- **Suite automatisée** : 48 tests Node, 24 tests Swift et 4 tests Rust (76 tests au total, zéro avertissement), incluant 39 outils différés (PDF/Office/Vision OCR, `web_deep`, `web_discover`, `image_search`, `todo`, `session_search`, `media_present`, presse-papiers, Calendrier macOS, fenêtres, notifications), 9 skills réécrites pour Dood, isolation shell `sandbox-exec`, purge Undo, MCP stdio, worktrees Git, mémoire sémantique, heures calmes, niveaux de présence et nouveaux mondes/variantes.

## Points ouverts pour les prochaines itérations

- Validation réelle avec clés API, OAuth et modèles locaux (texte, outils, annulation, expiration d’accès).
- Isolation système des commandes shell et tests sur réveil après veille macOS prolongée.
- Enrichissement des lieux, variantes d’avatar et connecteurs MCP HTTP authentifiés.
