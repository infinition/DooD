import AppKit
import Foundation

struct SkillMeta: Codable {
  let slug: String
  let name: String
  let description: String
  let path: String
}

enum SkillStore {
  static var rootURL: URL {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("Doodarium/skills")
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  static func ensureDefaults(root: URL = rootURL) {
    let fm = FileManager.default

    let starters: [(String, String)] = [
      (
        "dev-workflow",
        """
        ---
        name: Dev Workflow
        description: Inspect code, plan with todo, make surgical edit_file patches, review git diff and run tests.
        ---
        # Dev Workflow (Dood)

        1. Map the workspace first with `list_files` and `search_files`.
        2. Read target files with `read_file` to match existing style and conventions.
        3. For multi-step work, track progress with `todo`.
        4. Prefer `edit_file` over `write_file` when updating existing files so 1-click Undo stays surgical.
        5. Verify every change with `git_diff` and run tests or builds with `run_shell`.
        6. Keep outputs concise and never print or commit secrets.
        """
      ),
      (
        "web-research",
        """
        ---
        name: Web Research
        description: Search in user language and English, inspect links/frames/downloads with web_discover and cite verified links.
        ---
        # Web Research (Dood)

        1. Always query in both the user's language (e.g. French terms like "télécharger", "personnages", forums locaux) and English when searching niche or historical topics.
        2. Use `web_search` for targeted discovery, `web_discover` to extract raw links, download buttons, `<frame>` targets and RSS feeds (never use shell `curl` when `web_discover` or `web_fetch` works), and `web_deep` for parallel multi-source reading.
        3. Never conclude a resource does not exist solely because major English hubs (GitHub, Nexus, Archive.org) have no match; check regional forums and legacy fan sites.
        4. Cross-check dates, numbers and claims across sources and cite clickable Markdown links `[title](https://...)`.
        """
      ),
      (
        "ocr-and-documents",
        """
        ---
        name: OCR & Documents
        description: Extract text from PDFs, Office files (DOCX/XLSX/PPTX) and images via local macOS Vision OCR.
        ---
        # OCR & Documents (Dood)

        1. Locate the target file inside the Pod workspace with `list_files` or `search_files`.
        2. Call `read_extract` on `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.rtf` or image files (`.png`, `.jpg`, `.heic`).
        3. For long PDFs, summarize page-by-page key findings and quote exact figures or dates.
        4. If an image shows visual context the user should see again, display it with `media_present`.
        """
      ),
      (
        "cognitive-memory",
        """
        ---
        name: Cognitive Memory
        description: Recall durable facts, search past threads and store clean private, project or shared memories.
        ---
        # Cognitive Memory (Dood)

        1. Before asking the user to repeat context, check `recall_memory` and `session_search`.
        2. Store only durable facts, preferences or project decisions with `remember_fact` (use `project: true` for repository-specific rules, `shared: true` only for team-wide facts).
        3. When a fact changes, store the updated statement cleanly (contradictions on the same subject auto-supersede old facts).
        4. Never store API keys, passwords or temporary scratch notes in memory.
        """
      ),
      (
        "local-git",
        """
        ---
        name: Local Git & Worktrees
        description: Inspect status/diffs and use isolated git_worktree branches with controlled review and merge.
        ---
        # Local Git & Worktrees (Dood)

        1. Check `git_status` and `git_log` before modifying a repository.
        2. For risky refactors or parallel work alongside human edits, create an isolated worktree via `git_worktree(action: "create", branch: "dood/<slug>", target: ".wt-<slug>")`.
        3. Run tests inside the worktree, then inspect changes with `git_worktree(action: "review")`.
        4. Only call `git_worktree(action: "merge")` when the user approves and the main workspace is clean. Never push automatically.
        """
      ),
      (
        "long-running-work",
        """
        ---
        name: Missions & Watchers
        description: Structure multi-step missions with todo checklists, recurring schedules and reliable watchers.
        ---
        # Missions & Watchers (Dood)

        1. Break complex goals into 3-6 clear steps using `todo` and update statuses as you finish each step.
        2. Use `schedule_mission` for deferred or recurring tasks (`once`, `daily`, `weekdays`, `weekly`, `monthly`).
        3. For monitoring URLs or files, create targeted watchers with `create_watcher` and specific keywords to avoid noisy alerts.
        4. Review active schedules with `list_schedule` before creating duplicates.
        """
      ),
      (
        "deep-research-synthesis",
        """
        ---
        name: Deep Research Synthesis
        description: Combine web_deep, peer review via ask_dood and structured evidence-based synthesis.
        ---
        # Deep Research Synthesis (Dood)

        1. Start with `web_deep` on the core question, then follow up with `web_discover` or `web_fetch` on primary documentation or papers.
        2. Check `session_search` and `recall_memory` to connect with earlier findings.
        3. When a second perspective helps, consult a teammate Dood with `ask_dood` using a focused question.
        4. Present established facts separately from open uncertainties, with dated clickable links.
        """
      ),
      (
        "mac-automation",
        """
        ---
        name: Mac Automation
        description: Use clipboard, Calendar, window listing, desktop notifications and app opening safely.
        ---
        # Mac Automation (Dood)

        1. Check active context first with `system_info` or `list_windows` before taking desktop actions.
        2. Read clipboard only when asked (`clipboard_read`) and confirm before overwriting (`clipboard_write`).
        3. Inspect upcoming schedule with `calendar_list` before calling `calendar_add` (`YYYY-MM-DD`, `HH:MM`).
        4. Use `mac_notify` for concise, actionable alerts and `open_mac` to open verified URLs or local files.
        """
      ),
      (
        "systematic-debugging",
        """
        ---
        name: Systematic Debugging
        description: Reproduce bugs first, isolate root cause, apply minimal edit_file fix and verify with tests.
        ---
        # Systematic Debugging (Dood)

        1. Reproduce the failure first with `run_shell` and capture the exact error message.
        2. Trace the failing symbol using `search_files` and `read_file` before editing anything.
        3. Form a concrete hypothesis, apply the smallest `edit_file` fix, and re-run the failing test.
        4. Check `git_diff` and run the broader test suite to confirm zero regressions.
        """
      ),
    ]
    for (slug, body) in starters {
      let dir = root.appendingPathComponent(slug)
      let file = dir.appendingPathComponent("SKILL.md")
      if !fm.fileExists(atPath: file.path) {
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        try? body.write(to: file, atomically: true, encoding: .utf8)
      }
    }
  }

  static func create(name: String, steps: String, root: URL = rootURL) throws -> String {
    guard !name.isEmpty, name.count <= 64, !name.contains(where: { $0.isNewline }), !steps.isEmpty,
      steps.count <= 12000
    else { throw CocoaError(.fileWriteInvalidFileName) }
    let slug = "personal-" + UUID().uuidString.lowercased()
    let destination = root.appendingPathComponent(slug)
    try FileManager.default.createDirectory(
      at: destination, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
    let note = "---\nname: \(name)\ndescription: \(name)\n---\n\n" + steps + "\n"
    try Data(note.utf8).write(
      to: destination.appendingPathComponent("SKILL.md"), options: .withoutOverwriting)
    return slug
  }

  static func list() -> [SkillMeta] {
    ensureDefaults()
    let fm = FileManager.default
    let root = rootURL
    guard let entries = try? fm.contentsOfDirectory(atPath: root.path).sorted() else { return [] }
    var skills = [SkillMeta]()
    for entry in entries where !entry.hasPrefix(".") {
      let dir = root.appendingPathComponent(entry)
      let file = dir.appendingPathComponent("SKILL.md")
      guard fm.fileExists(atPath: file.path),
        let content = try? String(contentsOf: file, encoding: .utf8)
      else { continue }
      let parsed = parseFrontmatter(content, fallbackSlug: entry)
      skills.append(
        SkillMeta(
          slug: entry, name: parsed.name, description: parsed.description, path: file.path))
    }
    return skills
  }

  static func load(slugOrName: String) -> [String: Any] {
    let needle = slugOrName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let all = list()
    guard
      let match = all.first(where: { $0.slug == needle })
        ?? all.first(where: {
          $0.slug.lowercased() == needle || $0.name.lowercased() == needle
        })
    else {
      return [
        "ok": false,
        "error":
          "Skill '\(slugOrName)' not found. Available: \(all.map { $0.slug }.joined(separator: ", "))",
      ]
    }
    guard let content = try? String(contentsOfFile: match.path, encoding: .utf8) else {
      return ["ok": false, "error": "Could not read skill file"]
    }
    return [
      "ok": true,
      "slug": match.slug,
      "name": match.name,
      "description": match.description,
      "content": String(content.prefix(8000)),
    ]
  }

  static func parseFrontmatter(_ content: String, fallbackSlug: String) -> (
    name: String, description: String
  ) {
    let lines = content.components(separatedBy: .newlines)
    var name = fallbackSlug
    var desc = ""
    if lines.first?.trimmingCharacters(in: .whitespaces) == "---" {
      for line in lines.dropFirst() {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        if trimmed == "---" { break }
        if trimmed.lowercased().hasPrefix("name:") {
          let v = String(trimmed.dropFirst(5)).trimmingCharacters(in: .whitespaces)
          if !v.isEmpty { name = v }
        } else if trimmed.lowercased().hasPrefix("description:") {
          let v = String(trimmed.dropFirst(12)).trimmingCharacters(in: .whitespaces)
          if !v.isEmpty { desc = v }
        }
      }
    }
    if desc.isEmpty {
      desc =
        lines.first(where: {
          let t = $0.trimmingCharacters(in: .whitespaces)
          return !t.isEmpty && !t.hasPrefix("---") && !t.hasPrefix("#")
        })?.trimmingCharacters(in: .whitespaces) ?? name
    }
    return (name, String(desc.prefix(160)))
  }

  static func openFolder() {
    ensureDefaults()
    NSWorkspace.shared.open(rootURL)
  }
}

enum WorkspacePicker {
  @MainActor
  static func chooseDirectory(initial: String?) -> String? {
    let panel = NSOpenPanel()
    panel.canChooseDirectories = true
    panel.canChooseFiles = false
    panel.allowsMultipleSelection = false
    panel.canCreateDirectories = true
    if let initial, !initial.isEmpty {
      let expanded = (initial as NSString).expandingTildeInPath
      if FileManager.default.fileExists(atPath: expanded) {
        panel.directoryURL = URL(fileURLWithPath: expanded)
      }
    }
    return panel.runModal() == .OK ? panel.url?.path : nil
  }
}
