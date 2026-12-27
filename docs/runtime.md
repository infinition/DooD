# Dood runtime / Moteur de Dood

## English

### Current implementation (0.2.0)

Dood 0.2.0 embeds an independent Rust state-machine engine (`engine/src/main.rs`, bundled as `dood-engine`) supervised on demand by `Sources/Dood/Engine.swift` over private stdin/stdout pipes. Credentials never cross into the Rust process.

- **Agent loop**: `Web/inbox.js` routes conversations and scheduled missions to `runDoodTurn` in `Web/agent.js`. Each turn calls `dood-engine` for step limits, token/tool-call budgets, loop/repetition guards, history compaction, parallel read-only batching and SQLite execution journaling (`events.sqlite`, including interruption detection with `safeToResume` tracking).
- **Providers & streaming**: `Sources/Dood/LLMClient.swift` and `Sources/Dood/ProviderAuth.swift` support local servers (Ollama, LM Studio, LAN endpoints), API keys (macOS Keychain) and OAuth. Each Dood can pick its own provider, model, tool packs, Soul fields and optional local MCP allowlist.
- **Tools, permissions & undo**: `Sources/Dood/ToolAccess.swift` enforces per-Dood packs, workspace path boundaries (including symlink checks), personal procedure access and MCP server allowlists natively before `Sources/Dood/ToolRunner.swift` runs. Direct file edits persist guarded backups in `Sources/Dood/Checkpoints.swift` (conflict-checked across restarts). Isolated Git worktrees support `create`, `review`, controlled `merge` (refusing dirty main workspaces and aborting cleanly on conflicts, never pushing) and `remove`.
- **Memory**: `Sources/Dood/MemoryStore.swift` stores private, shared and project-scoped facts in `memory.sqlite` with hybrid FTS5 + local 128-dim semantic vector recall, Hebbian reinforcement, automatic contradiction resolution, in-place editing and background consolidation/decay.
- **Optional local MCP**: `Sources/Dood/MCPClient.swift` spawns configured local stdio MCP servers (`mcp.json`) strictly on demand, only for Doods whose `mcpServers` list authorizes that server, and terminates each child session immediately after the call.
- **Temporary chats & `.dood` exchange**: Temporary chats and multi-model group reviews (`Web/sessions.js`) run without local history, memory recall or tools. Portable `.dood` exports (`Web/exchange.js`) preserve appearance, Pod layout, CRT preference and pets while excluding credentials, chat history, tool permissions and memories.

<a id="verification"></a>
### Verification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg --install
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

Current automated suite: **48 Node tests, 24 Swift tests, 5 Rust tests (77 total)**. Note that model calls in automated tests are mocked; live provider runs and macOS sleep/wake cycles should be verified directly with real credentials.

## Français

### Fonctionnement actuel (0.2.0)

Dood 0.2.0 embarque un moteur Rust autonome (`engine/src/main.rs`, compilé en `dood-engine`) supervisé à la demande par `Sources/Dood/Engine.swift` via des tubes privés stdin/stdout. Aucun identifiant ni secret ne transite vers le processus Rust.

- **Boucle agentique** : `Web/inbox.js` oriente les discussions et missions planifiées vers `runDoodTurn` dans `Web/agent.js`. Chaque tour passe par `dood-engine` pour les limites d’étapes, les budgets (jetons et appels d’outils), la détection de boucles, la compaction d’historique, le parallélisme des lectures et la journalisation SQLite (`events.sqlite`, avec détection des interruptions et indicateur `safeToResume`).
- **Fournisseurs et diffusion** : `Sources/Dood/LLMClient.swift` et `Sources/Dood/ProviderAuth.swift` prennent en charge les serveurs locaux (Ollama, LM Studio, GPU réseau), les clés API (Trousseau macOS) et OAuth. Chaque Dood peut choisir son fournisseur, son modèle, ses packs d’outils, son profil et sa liste blanche MCP locale.
- **Outils, permissions et annulation** : `Sources/Dood/ToolAccess.swift` vérifie nativement les packs autorisés, les frontières du dossier de travail (liens symboliques compris), les procédures personnelles et les serveurs MCP avant toute exécution dans `Sources/Dood/ToolRunner.swift`. Les éditions de fichiers conservent des sauvegardes persistantes dans `Sources/Dood/Checkpoints.swift` avec contrôle de conflit après relance. Les worktrees Git isolés gèrent `create`, `review`, `merge` contrôlé (refus si le dépôt principal contient des modifications locales, annulation propre en cas de conflit, aucun push automatique) et `remove`.
- **Mémoire** : `Sources/Dood/MemoryStore.swift` stocke les faits privés, partagés et liés au projet dans `memory.sqlite` avec rappel hybride FTS5 + vecteurs sémantiques locaux (128 dimensions), renforcement hebbien, résolution automatique des contradictions, correction en place et consolidation au lancement.
- **MCP local facultatif** : `Sources/Dood/MCPClient.swift` lance les serveurs MCP stdio locaux déclarés (`mcp.json`) uniquement à la demande, pour les seuls Doods explicitement autorisés via `mcpServers`, puis ferme le processus dès la réponse reçue.
- **Discussions temporaires et partage `.dood`** : Les discussions temporaires et avis croisés (`Web/sessions.js`) s’exécutent sans historique local, sans mémoire ni outils. L’export `.dood` (`Web/exchange.js`) conserve l’apparence, le Pod, le choix d’écran CRT et les animaux tout en excluant les accès, conversations, outils et souvenirs.

### Vérification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg --install
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

Suite automatisée vérifiée : **48 tests Node, 24 tests Swift, 5 tests Rust (77 au total)**. Les appels modèles des tests sont simulés ; les essais réels de fournisseurs et de sortie de veille prolongée restent à valider en conditions réelles.
