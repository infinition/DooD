# Dood runtime / Moteur de Dood

## English

### Current implementation (0.2.0)

Dood 0.2.0 embeds an independent Rust state-machine engine (`engine/src/main.rs`, bundled as `dood-engine`) supervised on demand by `Sources/Dood/Engine.swift` over private stdin/stdout pipes. Credentials never cross into the Rust process.

- **Agent loop**: `Web/inbox.js` routes conversations and scheduled missions to `runDoodTurn` in `Web/agent.js`. Each turn calls `dood-engine` for step limits, token/tool-call budgets, loop/repetition guards, history compaction, parallel read-only batching and SQLite execution journaling (`events.sqlite`, including interruption detection with `safeToResume` tracking).
- **Providers & streaming**: `Sources/Dood/LLMClient.swift` and `Sources/Dood/ProviderAuth.swift` support local servers (Ollama, LM Studio, LAN endpoints), API keys (macOS Keychain) and OAuth. Each Dood can pick its own provider, model, tool packs, Soul fields and optional local MCP allowlist.
- **Tools, permissions & undo**: `Sources/Dood/ToolAccess.swift` enforces per-Dood packs, workspace path boundaries (including symlink checks), personal procedure access and MCP server allowlists natively before `Sources/Dood/ToolRunner.swift` runs. Direct file edits persist guarded backups in `Sources/Dood/Checkpoints.swift` (conflict-checked across restarts). Isolated Git worktrees support `create`, `review`, controlled `merge` (refusing dirty main workspaces and aborting cleanly on conflicts, never pushing) and `remove`.
- `Sources/Dood/MemoryStore.swift` stores private, shared and project facts in `memory.sqlite`. Retrieval combines SQLite FTS5 with cosine similarity on 128 hashed word and character trigram features. Consolidation runs at startup.
- **Optional local MCP**: `Sources/Dood/MCPClient.swift` spawns configured local stdio MCP servers (`mcp.json`) strictly on demand, only for Doods whose `mcpServers` list authorizes that server, and terminates each child session immediately after the call.
- **Temporary chats & `.dood` exchange**: Temporary chats and multi-model group reviews (`Web/sessions.js`) run without local history, memory recall or tools. Portable `.dood` exports (`Web/exchange.js`) preserve appearance, Pod layout, CRT preference and pets while excluding credentials, chat history, tool permissions and memories.

### Long conversations

Dood saves regular threads locally in `studio.json`. For each reply, `buildConversationMessages` in `Web/agent.js` starts with up to 16 recent text messages, excluding activity entries. The system prompt includes the Dood’s profile. A lookup using the last question can add up to five stored memories if it returns within 400 ms. The model can also call `session_search` to find excerpts in threads it participated in.

Rust compacts oversized requests within a single turn. It keeps recent messages and tool pairs, replaces part of the middle with short excerpts and carries up to 40 explicitly recorded findings through that turn. Neither the excerpts nor the findings automatically become a rolling history for future replies. Temporary conversations use a separate path without these lookups.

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

The automated suite passed **51 Node tests, 25 Swift tests, 6 Rust tests (82 total)**. Tests use simulated model replies. Verify live providers and macOS sleep and wake cycles separately.

## Français

### Fonctionnement actuel (0.2.0)

Dood 0.2.0 embarque un moteur Rust autonome (`engine/src/main.rs`, compilé en `dood-engine`) supervisé à la demande par `Sources/Dood/Engine.swift` via des tubes privés stdin/stdout. Aucun identifiant ni secret ne transite vers le processus Rust.

- **Boucle agentique** : `Web/inbox.js` oriente les discussions et missions planifiées vers `runDoodTurn` dans `Web/agent.js`. Chaque tour passe par `dood-engine` pour les limites d’étapes, les budgets (jetons et appels d’outils), la détection de boucles, la compaction d’historique, le parallélisme des lectures et la journalisation SQLite (`events.sqlite`, avec détection des interruptions et indicateur `safeToResume`).
- **Fournisseurs et diffusion** : `Sources/Dood/LLMClient.swift` et `Sources/Dood/ProviderAuth.swift` prennent en charge les serveurs locaux (Ollama, LM Studio, GPU réseau), les clés API (Trousseau macOS) et OAuth. Chaque Dood peut choisir son fournisseur, son modèle, ses packs d’outils, son profil et sa liste blanche MCP locale.
- **Outils, permissions et annulation** : `Sources/Dood/ToolAccess.swift` vérifie nativement les packs autorisés, les frontières du dossier de travail (liens symboliques compris), les procédures personnelles et les serveurs MCP avant toute exécution dans `Sources/Dood/ToolRunner.swift`. Les éditions de fichiers conservent des sauvegardes persistantes dans `Sources/Dood/Checkpoints.swift` avec contrôle de conflit après relance. Les worktrees Git isolés gèrent `create`, `review`, `merge` contrôlé (refus si le dépôt principal contient des modifications locales, annulation propre en cas de conflit, aucun push automatique) et `remove`.
- `Sources/Dood/MemoryStore.swift` conserve les faits privés, partagés et liés au projet dans `memory.sqlite`. Le rappel combine FTS5 et une similarité cosinus sur 128 dimensions obtenues par hachage de mots et de trigrammes de caractères. La consolidation démarre au lancement.
- **MCP local facultatif** : `Sources/Dood/MCPClient.swift` lance les serveurs MCP stdio locaux déclarés (`mcp.json`) uniquement à la demande, pour les seuls Doods explicitement autorisés via `mcpServers`, puis ferme le processus dès la réponse reçue.
- **Discussions temporaires et partage `.dood`** : Les discussions temporaires et avis croisés (`Web/sessions.js`) s’exécutent sans historique local, sans mémoire ni outils. L’export `.dood` (`Web/exchange.js`) conserve l’apparence, le Pod, le choix d’écran CRT et les animaux tout en excluant les accès, conversations, outils et souvenirs.

### Continuité des conversations

Le fil ordinaire est enregistré dans `studio.json`. Dans `Web/inbox.js`, `threadId` réunit les identifiants triés des participants. Une nouvelle question conserve ce fil et ouvre un nouveau tour Rust.

1. `runDoodTurn` dans `Web/agent.js` interroge `recall_memory` avec la dernière question. Il attend au plus 400 ms et ajoute au plus cinq souvenirs au contexte système. Ces faits proviennent des enregistrements en mémoire. La consolidation de ces faits ne résume pas le fil.
2. `buildConversationMessages` prend les 16 derniers messages textuels hors activité, question courante comprise si elle figure déjà dans le fil. Les réponses et les interventions des autres Doods comptent également.
3. `session_search` recherche des mots dans les fils auxquels ce Dood participe. L’outil renvoie cinq extraits par défaut et dix au maximum. Rendre l’outil disponible ne déclenche pas la recherche.
4. `Turn::compact` dans `engine/src/main.rs` intervient au-delà de huit messages et du seuil de taille du JSON sérialisé, 63 360 octets en mode local ou 253 440 autrement. Il conserve les deux premiers messages et au moins les six derniers, en préservant les appels et résultats associés. Il remplace la partie intermédiaire par les 160 premiers caractères de chacun de ses 14 derniers messages au maximum.
5. Le registre `finding` conserve jusqu’à 40 constats pendant ce tour. Le moteur retire le tour en fin d’exécution. Le rapport final de limite d’étapes peut rester visible comme réponse, mais aucun résumé cumulatif du fil n’est automatiquement réinjecté au tour suivant.

Les discussions temporaires suivent le chemin distinct de `Web/sessions.js`. Elles ne participent ni au rappel ni à la recherche des fils.

### Vérification

```sh
for f in Web/*.js; do node --check "$f" || exit 1; done
node --test Tests/*.test.cjs
swift test
(cd engine && cargo test)
scripts/build_app.sh --dmg
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

La suite automatisée a validé **51 tests Node, 25 tests Swift, 6 tests Rust (82 au total)**. Les tests simulent les réponses des modèles. Les fournisseurs réels et la sortie de veille prolongée restent à vérifier.
