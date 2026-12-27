# Dood runtime / Moteur de Dood

## English

### Current implementation

Dood 0.1.2 runs its own agent loop in WebKit. Each message goes through `Web/inbox.js` to `runLiveConversation` in `Web/agent.js`. A Dood selects a provider, model, tools and skills. The loop streams replies, handles tool calls and can ask another Dood for help. The step limits are 10 by default, 24 with the development pack and 32 in full mode.

The native bridge in `Sources/Dood/main.swift` passes requests to `LLMClient.swift` and `ProviderAuth.swift`. Available configurations include local servers, API keys and OAuth. Sending a request to a remote model can transmit conversation history, context and tool results. The native tools in `ToolRunner.swift` can access files and run shell commands. A Pod chooses the default working directory. The current permission prompts are implemented in JavaScript. The working directory alone provides no process isolation.

`studio.json` holds conversations, settings and schedules. `MemoryStore.swift` uses SQLite for facts. `WorkspaceManager.swift` manages local skills and file backups. The undo index is held in memory. `Edge.swift` manages notifications and `Web/edge.js` frames the portrait. The eyes-only setting changes the passive alert. The full roster appears on hover.

### Integration boundaries

`Web/runtime.js` contains a simulation adapter and a testable codec for [LaRuche](https://github.com/infinition/LaRuche). Neither drives live chat. The codec has no network connection. [Grok Build](https://github.com/xai-org/grok-build) is an architectural reference. Dood does not currently invoke its coding agent.

For a LaRuche backend, bind each local thread and Dood to a remote session. The native transport should authenticate the node and forward approvals, cancellations and streaming events. Enforce the Dood’s tool permissions, memory scope and working directory at the execution boundary. A single backend should own each run, including retries and scheduling.

## Français

### Fonctionnement actuel

Dood 0.1.2 exécute sa propre boucle dans WebKit. `Web/inbox.js` transmet les messages à `runLiveConversation` dans `Web/agent.js`. Chaque Dood peut choisir un fournisseur, un modèle, des outils et des compétences. La boucle diffuse les réponses, traite les appels d’outils et peut solliciter un autre Dood. Elle autorise 10 étapes par défaut, 24 avec les outils de développement et 32 en mode autonome.

Le pont natif de `Sources/Dood/main.swift` transmet les requêtes à `LLMClient.swift` et `ProviderAuth.swift`. Les configurations incluent les serveurs locaux, les clés API et OAuth. Un modèle distant peut recevoir l’historique, le contexte et les résultats des outils. `ToolRunner.swift` peut lire ou modifier des fichiers et lancer des commandes. Le Pod définit le dossier de travail par défaut. Les demandes d’autorisation sont gérées en JavaScript. Le choix du dossier ne suffit pas à isoler le processus.

`studio.json` conserve les conversations, les réglages et le planning. `MemoryStore.swift` utilise SQLite pour les faits mémorisés. `WorkspaceManager.swift` gère les compétences locales et les sauvegardes de fichiers. L’index d’annulation reste en mémoire. `Edge.swift` pilote les notifications et `Web/edge.js` cadre le portrait. Le mode « Yeux seuls » concerne l’alerte au repos. Le survol affiche les Doods entiers.

### Intégrations

`Web/runtime.js` contient un simulateur et un codec de test pour [LaRuche](https://github.com/infinition/LaRuche). La conversation active suit un autre chemin. Le codec n’ouvre aucune connexion réseau. [Grok Build](https://github.com/xai-org/grok-build) sert de référence architecturale. Dood n’appelle actuellement pas son agent de développement.

Pour utiliser LaRuche comme moteur, associer une session distante à chaque couple fil et Dood. Le transport natif devra authentifier le nœud et transmettre les validations, les annulations et les événements en continu. Le moteur qui exécute les outils devra appliquer les permissions du Dood et délimiter son accès à la mémoire et aux fichiers. Un seul moteur doit gérer chaque exécution, ses reprises et sa planification.
