# Runtime interface / Interface du moteur

## English

Version 0.3 uses only the simulator in `Web/runtime.js`. The chat and the Mac drawer share persistent threads. No API credentials, network transport, model or tool execution are included.

1. `Web/inbox.js` creates a request with an ID, a stable local thread ID, recipient IDs, mode, text, timestamps in milliseconds and per-bot Pod context. Sorting the IDs gives the thread key. A restored bot gets its own ID and starts with an empty history.
2. `dispatch(request, emit)` is the integration point. It may return a promise. The simulator queues missions or responds immediately. `collectReply` joins tokens by request and author and rejects replies to deleted threads.
3. `laRucheExchange` is a transport-free codec for [LaRuche](https://github.com/infinition/LaRuche). Use one exchange per recipient, with a remote session scoped to that thread and recipient. It maps conversational text to the local node's `/ws/chat` protocol. It handles session, token, tool activity and end events. It sends no Pod details and cannot launch tools. The fixture tests run without a server.
4. A future native transport can keep credentials in Keychain, authenticate to a selected node and route events to the main window. Maintain one writer per thread. Keep tool approval, cancellation, reconnection and retry policy in the transport. Stream updates in batches. The current simulation timeline must be disabled when using a real scheduler.

## Français

Seul le simulateur est actif. Une demande contient le texte, les destinataires, la date et une copie du contexte de chaque pod. Les identifiants du fil, de la requête et du bot sont distincts. La galerie ne copie jamais les conversations. Une restauration conserve le modèle, les pièces, les objets placés et les animaux.

Pour brancher [LaRuche](https://github.com/infinition/LaRuche), remplacer le simulateur injecté dans `Web/inbox.js`. Le codec de `Web/runtime.js` prépare les messages de discussion pour `/ws/chat`. Il conserve la session distante par bot et par fil. Les événements `tool_call` signalent une activité sans exécuter de commande. Les tests injectent les événements en mémoire. Aucun canal réseau ne s’ouvre.

La prochaine étape côté Mac sera de gérer l’authentification, les autorisations et l’annulation dans un service natif. Pour les missions, relier les identifiants locaux au catalogue `/api/missions` et aux exécutions `/api/missions/:slug/run`. Les horaires pourront provenir de `/api/cron`. La file locale devra céder la main à ce service pour éviter les doubles départs. Prévoir un accord explicite avant de transmettre le contenu du pod.

[brok-pot-harness](https://github.com/river-li/brok-pot-harness) et [Grok Build](https://github.com/xai-org/grok-build) servent de références pour la séparation de l’interface, du moteur et de l’espace de travail. Aucun de ces projets n’est embarqué.
