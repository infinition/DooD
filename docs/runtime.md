# Dood runtime / Moteur de Dood

## English

### Current implementation (0.2.1)

Dood 0.2.1 embeds an independent Rust state-machine engine (`engine/src/main.rs`, bundled as `dood-engine`) supervised on demand by `Sources/Dood/Engine.swift` over private stdin/stdout pipes. Credentials never cross into the Rust process.

- **Agent loop**: `Web/inbox.js` routes conversations and scheduled missions to `runDoodTurn` in `Web/agent.js`. Each turn calls `dood-engine` for step limits, token/tool-call budgets, loop/repetition guards, history compaction, parallel read-only batching and SQLite execution journaling (`events.sqlite`, including interruption detection with `safeToResume` tracking).
- **Providers & streaming**: `Sources/Dood/LLMClient.swift` and `Sources/Dood/ProviderAuth.swift` support local servers (Ollama, LM Studio, LAN endpoints), API keys (macOS Keychain) and OAuth. Each Dood can pick its own provider, model, tool packs, Soul fields and optional local MCP allowlist.
- **Tools, permissions & undo**: `Sources/Dood/ToolAccess.swift` enforces per-Dood packs, workspace path boundaries (including symlink checks), personal procedure access and MCP server allowlists natively before `Sources/Dood/ToolRunner.swift` runs. Direct file edits persist guarded backups in `Sources/Dood/Checkpoints.swift` (conflict-checked across restarts). Isolated Git worktrees support `create`, `review`, controlled `merge` (refusing dirty main workspaces and aborting cleanly on conflicts, never pushing) and `remove`.
- `Sources/Dood/MemoryStore.swift` stores private, shared and project facts in `memory.sqlite`. Retrieval combines SQLite FTS5 with cosine similarity on 128 hashed word and character trigram features. Consolidation runs at startup.
- **Optional local MCP**: `Sources/Dood/MCPClient.swift` spawns configured local stdio MCP servers (`mcp.json`) strictly on demand, only for Doods whose `mcpServers` list authorizes that server, and terminates each child session immediately after the call.
- **Temporary chats & `.dood` exchange**: Temporary chats and multi-model group reviews (`Web/sessions.js`) run without local history, memory recall or tools. Portable `.dood` exports (`Web/exchange.js`) preserve appearance, Pod layout, CRT preference and pets while excluding credentials, chat history, tool permissions and memories.

### Long conversations

Dood combines the profile and project scope, recent messages, a rolling extractive digest with a daily journal, explicitly stored facts and archived conversation search. Only private turns can read private memories. Thread memory controls automatic lookup, personal capture, exclusions and the context estimate per model. The digest stores source references in `studio.json`. It uses no additional inference. It can miss implicit decisions.

When a provider rejects the context before streaming, Dood retries inference up to twice with smaller budgets. Rust preserves the outstanding user request, tool batches and turn counters. Cancellation, explicit limits, an oversized request that cannot be reduced and process failures can still end a turn.

### Local documents and watchers

Dood builds its own SQLite FTS5 index and sentence vectors with macOS Natural Language. Only selected folders are indexed. Each result is checked against the Dood’s access and the file’s current size and modification time. PDF pages, captions and overlapping excerpts retain source locations. Refresh manually after editing. Document lookup suppresses unrelated tools after retrieval. Previously answered questions remain in conversation history, including after switching providers. The database is local and unencrypted. Protect the Mac account and backups.

The native watcher compares local observations with stored fingerprints. Only transitions and timers produce automatic alerts. Neither checks nor notifications start a model request. The app must remain running.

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

The automated suite passed **56 Node tests, 31 Swift tests, 7 Rust tests (94 total)**. Tests use simulated model replies. Verify live providers and macOS sleep and wake cycles separately.

## Français

### Fonctionnement actuel (0.2.1)

Dood 0.2.1 embarque un moteur Rust autonome (`engine/src/main.rs`, compilé en `dood-engine`) supervisé à la demande par `Sources/Dood/Engine.swift` via des tubes privés stdin/stdout. Aucun identifiant ni secret ne transite vers le processus Rust.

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

### Index documentaire

Dood crée `~/Library/Application Support/Doodarium/Doodarium-index/library.sqlite` après ouverture de la bibliothèque. Chaque Dood reçoit des droits sur les dossiers choisis avec le sélecteur système. Le dernier retrait supprime l’index de ce dossier. Le stockage SQLite local contient du texte en clair. Les réponses et noms de sources déjà inscrits dans un fil restent dans cet historique, y compris si le fournisseur change.

L’index combine FTS5, BM25 et les vecteurs de phrases disponibles sur macOS en français et anglais. Le calcul de similarité parcourt les vecteurs autorisés. La recherche textuelle reste disponible sans modèle de phrases. Chaque extrait indique le nom du fichier et, selon le format, la page, le passage ou le minutage. Les extraits voisins accompagnent le passage retenu. Les références ouvrent le Finder. L’actualisation compare taille et date, ignore les liens symboliques et retire les fichiers absents. Elle se déclenche manuellement. Aucun autre logiciel de gestion documentaire ni index existant ne sont nécessaires.

PDFKit extrait le texte page par page. Vision traite les pages sans texte et les images. Les fichiers texte UTF-8, les sous-titres VTT/SRT et certains formats bureautiques passent par le lecteur local. Pour les médias sans sous-titres, choisir un modèle Whisper local compatible avec whisper-cli et installer ffmpeg et whisper-cli dans un dossier bin Homebrew. Les fichiers non PDF et non multimédias au-delà de 32 Mio sont ignorés. Le lecteur bureautique actuel se limite à 24 000 caractères, à la première feuille XLSX et aux trois premières diapositives PPTX.

La recherche automatique détecte les questions documentaires par indices lexicaux. Le Dood peut affiner avec `library_search` dans une discussion individuelle. Les groupes et délégations en sont exclus. Les extraits sont fournis comme données non fiables et les outils disponibles après récupération se limitent à la recherche documentaire et au calcul. L’accès distant exige une autorisation par Dood, adresse et modèle. Le repli entre fournisseurs est alors désactivé.

### Veilles locales

Les veilles comparent les relevés aux empreintes dans `watch.json`. Les règles suivent les changements, apparitions, disparitions, pannes et rétablissements. Le premier relevé établit la référence. Les contrôles réseau lisent au plus les deux premiers Mio, les fichiers les deux derniers Mio et les dossiers les noms des enfants directs. L’intervalle minimum est de 30 secondes. Une vérification manuelle donne un état. Les alertes ne sollicitent aucun modèle. L’application doit rester lancée.

### Vérification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

La suite automatisée a validé **56 tests Node, 31 tests Swift, 7 tests Rust (94 au total)**. Les tests simulent les réponses des modèles. Les fournisseurs réels et la sortie de veille prolongée restent à vérifier.
