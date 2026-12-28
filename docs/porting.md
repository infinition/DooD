# Cross-Platform Porting Contract (Windows & Linux)

Dood separates its portable core (`Web/` UI and `engine/` Rust runtime) from the native host shell (`Sources/Dood/` on macOS). A Windows (WebView2 / WinUI / Tauri) or Linux (WebKitGTK / Tauri) host only needs to implement the core bridge contract below; macOS-specific desktop enhancements are strictly optional and capability-gated.

## 1. Portable Core (Shared As-Is)

- **`engine/` (Rust binary `dood-engine`)**: compiles directly on macOS, Windows, and Linux (`cargo build --release`). Communicates over JSON lines on `stdin`/`stdout` and stores execution metadata in SQLite (`rusqlite` bundled).
- **`Web/` (HTML / CSS / JS / SVG / locales)**: zero external frontend build step, responsive layout for desktop and small viewports, full EN/FR localization under `Web/locales/`.

## 2. Platform Capability Flags (`boot(args)`)

When booting `Web/index.html`, the native host passes a `platformCapabilities` object:

```json
{
  "os": "macos | windows | linux | web",
  "desktopWidget": true,
  "edgeOverlay": true,
  "nativeMenuBar": true
}
```

If a platform sets `desktopWidget: false` or `edgeOverlay: false` (or omits `platformCapabilities` completely), the UI automatically hides the corresponding controls and never blocks normal operation of Doodarium, Pods, Forge, Messages, Planning, DoodMeet, RAG, or MCP.

| Feature | macOS Host | Windows / Linux Fallback |
| :--- | :--- | :--- |
| **Desktop Terrarium Widget** | Borderless desktop-level `NSPanel` (`DesktopWidget.swift`), pauses on occlusion/sleep | Optional: `desktopWidget: false` hides toggle cleanly, or host can embed `widgetView: true` in a normal frameless window |
| **Screen-Edge Peek Overlay** | Global mouse monitor + `NSPanel` (`Edge.swift`) | Optional: `edgeOverlay: false` hides edge settings; system tray / main window stays primary |
| **Local Document Index (RAG)** | SQLite FTS5 + `NLEmbedding` + `PDFKit` / Vision OCR | SQLite FTS5 + optional local embeddings / `pdftotext` or PDFium |
| **Command Sandbox** | macOS Seatbelt (`sandbox-exec`) | Windows Job Objects / AppContainer or Linux `bwrap` / seccomp |
| **Secrets & OAuth** | macOS Keychain | Windows Credential Manager (`DPAPI`) / Linux `libsecret` |

## 3. Minimal Required Bridge Actions

To run Dood end-to-end on Windows or Linux, a host shell implements:

1. **State persistence**: `save`, `lang`
2. **Engine & LLM**: `engine`, `llmRequest`, `llmCancel`, `llmEndTurn`, `saveKey`, `clearKey`, `refreshAuth`, `testApi`, `discoverModels`
3. **Tools & Workspace**: `runTool`, `pickWorkspace`, `undoCheckpoint`, `listInterrupted`, `clearInterrupted`
4. **Skills & Portability**: `refreshSkills`, `openSkillsFolder`, `saveProcedure`, `exportSkill`, `importSkill`, `exportDood`, `importDood`
5. **Background Watchers & Schedule**: `syncWatchers`, `checkWatcher`, `setAlarm`
6. **Local Documents (RAG)**: `documents` (`status`, `add`, `remove`, `refresh`, `search`, `inventory`, `share`, `reveal`)
7. **Optional MCP**: `listMCP`, `saveMCP`, `deleteMCP`, `testMCP`

Optional macOS-only actions (`detach`, `expand`, `hideEdge`, `previewEdge`, `notifyEdge`, `widgetMove`, `widgetSnap`, `openFromWidget`) are safely ignored when unsupported.
