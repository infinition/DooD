# Dood runtime / Moteur de Dood

## English

### Current implementation (0.3.4)

Dood retries a model request once on timeout, lost connection or offline status, with up to two such retries per agent turn. After system sleep the retry waits for wake and a 1.5 second delay. The request keeps the active provider, turn and tool results. The new response replaces partial text in the same bubble. The user can stop the wait. Recovery requires Dood to stay open and a retry may incur provider charges.

The native client keeps provider continuation fields only for the current tool loop. A mock transport exercises the streaming round trip and isolation. `mcp_resources` lists text sources on an allowed server and rechecks the exact URI in the same stdio session before reading. Binary payloads are ignored. The client never opens a resource URI directly.

Dood 0.3.4 embeds an independent Rust state-machine engine (`engine/src/main.rs`, bundled as `dood-engine`) supervised on demand by `Sources/Dood/Engine.swift` over private stdin/stdout pipes. Credentials never cross into the Rust process.

- **Agent loop**: `Web/inbox.js` routes conversations and scheduled missions to `runDoodTurn` in `Web/agent.js`. Each turn calls `dood-engine` for step limits, token/tool-call budgets, loop/repetition guards, history compaction, parallel read-only batching and SQLite execution journaling (`events.sqlite`, including interruption detection with `safeToResume` tracking).
- **Providers & streaming**: `Sources/Dood/LLMClient.swift` and `Sources/Dood/ProviderAuth.swift` support local servers (Ollama, LM Studio, LAN endpoints), API keys (macOS Keychain) and OAuth. Each Dood can pick its own provider, model, tool packs, Soul fields and optional local MCP allowlist.
- **Tools, permissions & undo**: `Sources/Dood/ToolAccess.swift` enforces per-Dood packs, workspace path boundaries (including symlink checks), personal procedure access and MCP server allowlists natively before `Sources/Dood/ToolRunner.swift` runs. Direct file edits persist guarded backups in `Sources/Dood/Checkpoints.swift` (conflict-checked across restarts). Isolated Git worktrees support `create`, `review`, controlled `merge` (refusing dirty main workspaces and aborting cleanly on conflicts, never pushing) and `remove`.
- `Sources/Dood/MemoryStore.swift` stores private, shared and project facts in `memory.sqlite`. Retrieval combines SQLite FTS5 with cosine similarity on 128 hashed word and character trigram features. Consolidation runs at startup.
- **Optional local MCP**: `Sources/Dood/MCPClient.swift` spawns configured local stdio MCP servers (`mcp.json`) strictly on demand, only for Doods whose `mcpServers` list authorizes that server, and terminates each child session immediately after the call.
- **Temporary chats & `.dood` exchange**: Temporary chats and multi-model group reviews (`Web/sessions.js`) run without local history, memory recall or tools. Portable `.dood` exports (`Web/exchange.js`) preserve appearance, Pod layout, CRT preference and pets while excluding credentials, chat history, tool permissions and memories.

### Long conversations

Dood combines the profile and project scope, recent messages, a rolling extractive digest with a daily journal, explicitly stored facts and archived conversation search. Only private turns can read private memories. Thread memory controls automatic lookup, personal capture, exclusions and the context estimate per model. The digest stores source references in `studio.json`. It uses no additional inference. It can miss implicit decisions.

When a provider rejects the context before streaming, Dood retries inference up to twice with smaller budgets. Rust preserves the outstanding user request, tool batches and turn counters. Cancellation, explicit limits, an oversized request that cannot be reduced and process failures can still end a turn.

### Profile and fiction

The local profile is stored in `studio.json`. Sharing is opt-in per Dood and field. A remote grant is bound to the provider, endpoint and model. Group conversations, delegated jobs, scheduled missions and temporary sessions do not receive the profile. Removing a grant does not erase existing messages or separate memories. Photos stay local. The macOS picker keeps a 192-pixel preview without the original metadata.

Nimbo uses a separate per-Dood journal with 39 localized stories across the collection. Story requests and replies carry a fiction flag and are excluded from recall, digests and session search. Spontaneous stories use the idle routine and respect quiet hours. No timer polls for them.

### Local documents and watchers

Dood builds its own SQLite FTS5 index and sentence vectors with macOS Natural Language. Only selected folders are indexed. Each result is checked against the Dood’s access and the file’s current size and modification time. PDF pages, captions and overlapping excerpts retain source locations. Refresh manually or enable macOS file events per folder. The library stores each folder once. Settings lists authorized Doods, per-file passage counts, vectors and skipped extractions. Group queries search only the intersection of the participants’ grants. Explicit `/docs` searches and recognized personal document queries in groups or without remote consent return local excerpts without invoking a model. Private model-backed personal lookups restrict tools to document search and arithmetic, including when there are no hits. Detection uses language patterns. These controls do not sandbox general shell access. Previously answered questions remain in conversation history, including after switching providers. The database is local and unencrypted. Protect the Mac account and backups.

The native watcher compares local observations with stored fingerprints. Only transitions and timers produce automatic alerts. Neither checks nor notifications start a model request. The app must remain running.

### Local measurements, build 12

The last 18 messages, up to 48 entries including tool activity, render first. Scrolling up prepends earlier entries while preserving the visible row. This is a display limit only. In an isolated WKWebView with 450 synthetic messages, synchronous layout on returning to chat took 53 to 57 ms versus 969 to 990 ms before the change. The corresponding switches to a Pod or the shared room took 25 to 42 ms versus 124 to 129 ms. These are six samples per direction after optimization on one Mac, excluding model and network time.

The GitHub watcher hashes the 30 most recently updated issues and pull requests, including closed items. It does not retrieve every review event. GitHub CLI runs with fixed endpoints, outside the agent shell. Dood can remember write and merge permissions independently for each Dood and repository. Merge checks compare the head SHA and supply it to GitHub. Repository rules still apply.

<a id="verification"></a>
### Verification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

The suite passed **108 Node tests, 69 Swift tests and 8 Rust tests**. Set `DOOD_OLLAMA_MODEL` and optionally `DOOD_OLLAMA_PORT` to run the opt-in loopback test. It passed with `qwen3:4b-instruct` for tool calls, replies and cancellation. API keys, OAuth and long sleep cycles still need live verification.

`DOOD_BENCH_DOCUMENTS=1 swift test -c release --filter DocumentTests.testTenThousandDocuments` measured 112.49 seconds to write and index 10,000 synthetic short files with vectors. Ten reference queries averaged 19.65 ms. This measures a short-text workload, with one passage per file. PDF parsing and OCR can take considerably longer.

## Français

### Fonctionnement actuel (0.3.4)

Si la requête expire ou que la connexion se coupe, Dood réessaie une fois par requête, dans la limite de deux reprises par tour. En cas de veille du Mac, Dood attend le réveil puis 1,5 seconde. Il conserve le fournisseur actif, le tour et les résultats des outils. La nouvelle réponse remplace le texte partiel dans la même bulle. L’utilisateur peut arrêter l’attente. Dood doit rester ouvert et le fournisseur peut facturer la nouvelle requête.

Les données de continuation restent en mémoire native pour la boucle en cours. Un transport de test vérifie la restitution et l’isolation des tours. `mcp_resources` liste les ressources d’un serveur autorisé et revalide chaque URI dans la session stdio avant lecture. Seul le texte associé à l’URI demandée est renvoyé. Le client ne résout jamais cette URI lui-même.

Dood 0.3.4 embarque un moteur Rust autonome (`engine/src/main.rs`, compilé en `dood-engine`) supervisé à la demande par `Sources/Dood/Engine.swift` via des tubes privés stdin/stdout. Aucun identifiant ni secret ne transite vers le processus Rust.

- **Boucle agentique** : `Web/inbox.js` oriente les discussions et missions planifiées vers `runDoodTurn` dans `Web/agent.js`. Chaque tour passe par `dood-engine` pour les limites d’étapes, les budgets (jetons et appels d’outils), la détection de boucles, la compaction d’historique, le parallélisme des lectures et la journalisation SQLite (`events.sqlite`, avec détection des interruptions et indicateur `safeToResume`).
- **Fournisseurs et diffusion** : `Sources/Dood/LLMClient.swift` et `Sources/Dood/ProviderAuth.swift` prennent en charge les serveurs locaux (Ollama, LM Studio, GPU réseau), les clés API (Trousseau macOS) et OAuth. Chaque Dood peut choisir son fournisseur, son modèle, ses packs d’outils, son profil et sa liste blanche MCP locale.
- **Outils, permissions et annulation** : `Sources/Dood/ToolAccess.swift` vérifie nativement les packs autorisés, les frontières du dossier de travail (liens symboliques compris), les procédures personnelles et les serveurs MCP avant toute exécution dans `Sources/Dood/ToolRunner.swift`. Les éditions de fichiers conservent des sauvegardes persistantes dans `Sources/Dood/Checkpoints.swift` avec contrôle de conflit après relance. Les worktrees Git isolés gèrent `create`, `review`, `merge` contrôlé (refus si le dépôt principal contient des modifications locales, annulation propre en cas de conflit, aucun push automatique) et `remove`.
- `Sources/Dood/MemoryStore.swift` conserve les faits privés, partagés et liés au projet dans `memory.sqlite`. Le rappel combine FTS5 et une similarité cosinus sur 128 dimensions obtenues par hachage de mots et de trigrammes de caractères. La consolidation démarre au lancement.
- **MCP local facultatif** : `Sources/Dood/MCPClient.swift` lance les serveurs MCP stdio locaux déclarés (`mcp.json`) uniquement à la demande, pour les seuls Doods explicitement autorisés via `mcpServers`, puis ferme le processus dès la réponse reçue.
- **Discussions temporaires et partage `.dood`** : Les discussions temporaires et avis croisés (`Web/sessions.js`) s’exécutent sans historique local, sans mémoire ni outils. L’export `.dood` (`Web/exchange.js`) conserve l’apparence, le Pod, le choix d’écran CRT et les animaux tout en excluant les accès, conversations, outils et souvenirs.

### Continuité des conversations

Le fil reste dans `studio.json`. Dood assemble cinq sources selon la place disponible.

1. Le profil, les instructions, le pod et le périmètre du projet cadrent la réponse.
2. Les échanges récents occupent une enveloppe estimée en caractères, avec un maximum de 80 messages. La fenêtre se règle par Dood et modèle. Le message en cours reste prioritaire.
3. `Web/continuity.js` classe localement les objectifs, décisions, corrections, demandes et résultats. Le résumé évolutif et le journal quotidien référencent les lignes du fil. Les extraits sont reconstruits au besoin. Le classement heuristique peut manquer une décision implicite ou mal rapprocher deux corrections.
4. En privé, le curateur reconnaît les préférences et demandes explicites courtes en français et anglais. Il filtre les secrets les plus courants. Le Dood peut appeler `remember_fact`, `recall_memory` et `forget_memory`. Le rappel automatique attend une seconde au maximum et injecte jusqu’à cinq faits pertinents. Les deux options de lecture automatique et d’écriture sont indépendantes.
5. Les archives du fil alimentent les extraits pertinents. `session_search` permet une recherche explicite dans les fils du Dood. Les groupes et délégations restent limités au fil courant. Les discussions temporaires suivent un chemin séparé sans outils ni rappel.

Une demande refusée pour dépassement de contexte avant le premier fragment peut être retentée deux fois. `shrink` réduit le contexte du même tour Rust sans relancer les outils. Les résultats restent associés aux appels. Le registre de constats est propre au tour. Un arrêt explicite, une panne, une limite de budget ou une consigne trop volumineuse peuvent interrompre le travail.

### Profil et récits

Le profil est dans `studio.json`. Son partage est désactivé par défaut. Chaque autorisation porte sur un Dood, les champs sélectionnés et une destination locale ou une combinaison fournisseur distant, adresse et modèle. Le profil ne rejoint ni les discussions de groupe ou temporaires, ni les délégations ou missions programmées. La révocation ne supprime pas les anciennes réponses ou souvenirs distincts. La vignette photo macOS mesure 192 pixels et ne reprend pas les métadonnées de l’original.

Les carnets de Nimbo puisent dans 39 récits traduits. Le lieu d’origine reste stable par Dood et certains textes dépendent du pod. Les lignes marquées `fiction` sont exclues du contexte, des recherches et du journal de mémoire. Les apartés suivent le cycle de vie existant, les heures calmes et les périodes d’activité. La commande `/nimbo` fonctionne hors ligne.

### Index documentaire

Dood crée `~/Library/Application Support/Doodarium/Doodarium-index/library.sqlite` après ouverture de la bibliothèque. Chaque Dood reçoit des droits sur les dossiers choisis avec le sélecteur système. Le dernier retrait supprime l’index de ce dossier. Le stockage SQLite local contient du texte en clair. Les réponses et noms de sources déjà inscrits dans un fil restent dans cet historique, y compris si le fournisseur change.

L’index combine FTS5, BM25 et les vecteurs de phrases disponibles sur macOS en français et anglais. Le calcul de similarité parcourt les vecteurs autorisés. La recherche textuelle reste disponible sans modèle de phrases. Chaque extrait indique le nom du fichier et, selon le format, la page, le passage ou le minutage. Les extraits voisins accompagnent le passage retenu. Les références ouvrent le Finder. L’actualisation compare taille et date, ignore les liens symboliques et retire les fichiers absents. Le choix est commun aux Doods qui partagent ce dossier. Le mode automatique facultatif utilise FSEvents, regroupe les événements, traite les fichiers modifiés et réexamine le dossier après un événement de répertoire ou un redémarrage. Aucun autre logiciel de gestion documentaire ni index existant ne sont nécessaires.

PDFKit extrait le texte page par page. Vision traite les pages sans texte et les images. Les fichiers texte UTF-8, les sous-titres VTT/SRT et certains formats bureautiques passent par le lecteur local. Pour les médias sans sous-titres, choisir un modèle Whisper local compatible avec whisper-cli et installer ffmpeg et whisper-cli dans un dossier bin Homebrew. Les fichiers non PDF et non multimédias au-delà de 32 Mio sont ignorés. Le lecteur bureautique actuel se limite à 24 000 caractères, à la première feuille XLSX et aux trois premières diapositives PPTX.

La recherche automatique détecte les questions documentaires par indices lexicaux. Le Dood peut affiner avec `library_search` dans une discussion individuelle. Chaque dossier est indexé une seule fois. La vue globale indique les Doods autorisés, le fichier en cours de traitement, les passages, les vecteurs et les extractions sans texte. Dans un groupe, Dood interroge uniquement les dossiers communs, sans modèle. La commande `/docs` force une recherche locale. C’est aussi le comportement des demandes personnelles reconnues quand le modèle distant n’a pas reçu d’autorisation. Les résultats locaux sont temporaires. Le modèle ne reçoit aucun extrait en groupe ou par délégation. Les extraits sont fournis comme données non fiables et les outils disponibles pour une demande personnelle reconnue, même sans résultat, se limitent à la recherche documentaire et au calcul. L’accès distant exige une autorisation par Dood, adresse et modèle. Le repli entre fournisseurs est alors désactivé. La détection repose sur des expressions et ne constitue pas un cloisonnement des commandes shell générales.

### Veilles locales

Les veilles comparent les relevés aux empreintes dans `watch.json`. Les règles suivent les changements, apparitions, disparitions, pannes et rétablissements. Le premier relevé établit la référence. Les contrôles réseau lisent au plus les deux premiers Mio, les fichiers les deux derniers Mio et les dossiers les noms des enfants directs. L’intervalle minimum est de 30 secondes. Une vérification manuelle donne un état. Les alertes ne sollicitent aucun modèle. L’application doit rester lancée.

### Mesures locales, build 12

Le fil affiche d’abord les 18 derniers messages, dans la limite de 48 entrées avec les actions. Remonter ajoute les entrées précédentes sans déplacer la ligne visible. Cette limite concerne uniquement l’affichage. Dans une WKWebView isolée, sur 450 messages synthétiques, le calcul du rendu au retour au chat a pris de 53 à 57 ms contre 969 à 990 ms avant modification. Le passage vers un Pod ou le salon commun a pris de 25 à 42 ms contre 124 à 129 ms. Six mesures par sens après optimisation sur un seul Mac, hors modèle et réseau.

La veille GitHub compare les 30 issues et PR les plus récemment modifiées, y compris les éléments fermés. Elle ne suit pas chaque événement de revue. Les requêtes utilisent des routes fixes avec GitHub CLI hors du shell de l’agent. Les autorisations d’écriture et de fusion se mémorisent séparément pour chaque couple Dood et dépôt. La fusion vérifie le commit de tête et transmet son identifiant à GitHub. Les règles du dépôt restent applicables.

### Vérification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

La suite a validé **108 tests Node, 69 tests Swift et 8 tests Rust**. Le test facultatif avec `DOOD_OLLAMA_MODEL` et `DOOD_OLLAMA_PORT` sur la boucle locale a validé les appels d’outils, la réponse et l’annulation avec `qwen3:4b-instruct`. Les clés API, OAuth et le réveil prolongé restent à tester en conditions réelles.

`DOOD_BENCH_DOCUMENTS=1 swift test -c release --filter DocumentTests.testTenThousandDocuments` a mesuré 112,49 secondes pour écrire et indexer 10 000 fichiers synthétiques courts, avec un vecteur chacun. Les dix recherches de référence ont pris 19,65 ms en moyenne. La lecture des PDF et la reconnaissance de texte peuvent prendre beaucoup plus de temps.

### Contrôle local 0.3.5

Le processus AppKit a produit huit captures avec des données de démonstration. Sur cet intervalle court, le maximum RSS observé était de 241 104 Kio et le maximum CPU de 40,9 % d’un cœur. Ces maxima échantillonnés pendant les captures ne représentent ni le repos ni la somme des processus WebKit et du moteur. La mesure de longue durée reste ouverte. Test des huit onglets WebKit à 1230 × 810, sans dépassement horizontal des sections. Le test de dictée simule le retour d’une transcription sans activer le microphone.

Les segments média de cinq minutes sont associés à la version du fichier et au modèle. Ils sont retirés après écriture complète ou suppression de la source. Les archives sont lues en mémoire, sans décompression sur disque, avec 1 000 entrées sélectionnées au maximum, 32 Mio par membre et 64 Mio au total. L’indexation des documents bureautiques couvre le texte et les valeurs enregistrées, sans exécuter les macros ni recalculer les formules.
