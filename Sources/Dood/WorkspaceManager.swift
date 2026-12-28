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
        description: Choose the right web tool (web_deep, web_search with domain filters, web_fetch with focus/probe/offset, web_discover multi-channel) and cite verified links.
        ---
        # Web Research (Dood)

        1. Pick the right tool first:
           - `web_deep` for a real question (searches and reads top 2-4 primary pages in parallel, with automatic JS-page fallback).
           - `web_search` with `allowed_domains` (pin primary docs/forums) or `blocked_domains` (cut content farms).
           - `web_fetch` with `offset` for long pages, `include_links: true` to crawl outward, or `focus` + `probe: true` to verify a single claim cheaply. Reads PDFs directly.
           - `web_discover` with `mode: "auto"` (page + robots/sitemap + Wayback CDX), `"links"` (frames & downloads), `"archive"` (Wayback CDX), `"sitemap"`, `"subdomains"`, and `ext: "pdf,zip,dsparty"`.
        2. Query in both the user's language (e.g. French player/forum terms) and English when searching niche or historical topics.
        3. Never conclude a resource does not exist solely because major English hubs have no match; check regional forums, legacy framesets and Wayback CDX.
        4. If a site requires login, CAPTCHA or a download countdown/wait-gate, stop immediately and provide the direct page URL to the user instead of sleeping or automating the gate.
        5. Cross-check dates, numbers and claims across sources and cite clickable Markdown links `[title](https://...)`.
        <!-- dood-skill:v2 -->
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
        description: Declare research_mode, record anti-compaction findings, run multi-angle web_deep/web_discover passes and write a cited synthesis.
        ---
        # Deep Research Synthesis (Dood)

        1. Declare `research_mode(reason)` BEFORE the first search so the step budget expands up to 30 and long-running pacing stays active.
        2. Check free local knowledge first: `recall_memory` and `session_search` to avoid repeating earlier work.
        3. Decompose the question into 3-5 independent angles (both user language and English), using `web_deep`, `web_search(allowed_domains/blocked_domains)` and `web_discover(mode: "auto"|"archive"|"sitemap", ext)`.
        4. Record every verified fact with its URL using `finding(claim, source)` so evidence survives context compaction.
        5. Verify key claims with `web_fetch(focus, probe: true)` or peer review via `ask_dood`, then synthesize separating established facts from open uncertainties with dated Markdown links.
        <!-- dood-skill:v2 -->
        """
      ),
      (
        "watcher-design",
        """
        ---
        name: Watcher Design
        description: Create low-noise URL, file or reminder watchers with precise keywords and sensible intervals.
        ---
        # Watcher Design (Dood)

        1. Inspect active routines with `list_schedule` before creating a new watcher to prevent duplicates.
        2. Test the target URL first with `web_fetch` or `web_discover` (prefer RSS/Atom feeds or stable status endpoints over ad-heavy homepages).
        3. Pick a concrete `keyword` and reasonable `interval_minutes` (typically 30-180 min for web pages, 5-15 min for urgent checks).
        4. Update or pause noisy watchers with `update_watcher` instead of recreating them.
        <!-- dood-skill:v2 -->
        """
      ),
      (
        "mac-automation",
        """
        ---
        name: Mac Automation
        description: Use Calendar, Reminders, Notes, Mail, Shortcuts, Apple Home scenes, installed apps, clipboard and notifications safely.
        ---
        # Mac Automation (Dood)

        1. Check active context first with `system_info`, `list_windows`, or `list_installed_apps`.
        2. Calendar & Reminders: read first with `calendar_list` or `reminders_list` before creating (`calendar_add`, `reminders_add`) or completing (`reminders_complete`).
        3. Notes: search existing notes with `notes_search` before adding a note with `notes_create`.
        4. Mail: search with `mail_search` first. Prefer `mail_draft` when the user wants to review a message; use `mail_send` only when explicitly asked to send. Use `mail_organize` with `message_ids` from `mail_search` (for `mark_read`, `flag`, `move_junk`, `trash`, `move`).
        5. Shortcuts & Apple Home (Maison): list available shortcuts with `shortcuts_list` or `home_control(action="list")`. Trigger lights, smart plugs or scenes via `home_control(action="run", target="...")`, or create a new signed `.shortcut` with `shortcuts_create`.
        6. Clipboard & alerts: read clipboard only when asked (`clipboard_read`), confirm before overwriting (`clipboard_write`), and use `mac_notify` for concise alerts.
        <!-- dood-skill:v2 -->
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
      (
        "paper-review",
        """
        ---
        name: Paper Review
        description: Compare research papers, preprints, baselines and evidence.
        ---
        # Paper Review

        For a literature review, state the subject, period and baseline. Use `research_mode` for broad work.
        Search by concept and alternate terms using `web_search`, including arxiv.org and conference proceedings.
        Open each primary source with `web_fetch`. Check title, authors, version, original submission date and review status.
        Deduplicate revisions by identifier. Compare metrics only on matching datasets, evaluation splits and budgets.
        Use `finding` for each supported claim and URL. Separate measured gains, limitations and hypotheses.
        If only the abstract is available, mark that limitation. Cite primary links and dates in the user's language.
        """
      ),
      (
        "patch-review",
        """
        ---
        name: Patch Review
        description: Review a local diff for regressions and missing tests.
        ---
        # Patch Review

        Start with `git_status` and `git_diff`. Identify the changed contract and trace one caller and its tests using `search_files` and `read_file`.
        Inspect error handling, cancellation, saved data compatibility and the effect on unrelated callers.
        When permitted, run focused tests with `run_shell`. Report observed failures separately from untested risks.
        Order findings by user impact. Include the file, location, triggering input and expected behavior for each finding.
        A review leaves the working tree unchanged. Do not publish comments or alter branches.
        """
      ),
      (
        "test-first",
        """
        ---
        name: Test First
        description: Develop a feature against a failing behavioral test.
        ---
        # Test First

        Inspect the nearest existing tests and test runner in the selected workspace.
        Turn the requested behavior into one observable example, including an edge case.
        Write a focused test with `edit_file`. Run it and verify it fails for the expected reason.
        Implement the change, run the focused test and adjacent suite, then inspect `git_diff`.
        If tests cannot run, report the exact blocker. Keep unrelated work intact.
        """
      ),
      (
        "project-map",
        """
        ---
        name: Project Map
        description: Trace a feature from its entry point to storage and tests.
        ---
        # Project Map

        Use `list_files` to find the project guide, entry points and manifests. Skip generated code and private state.
        Use `search_files` and `read_file` to trace the requested behavior through its callers to its data source and tests.
        Return a short ordered path with real symbols and relative file references. Identify any missing evidence.
        Keep this inspection read-only. Distinguish current implementation from roadmap items.
        """
      ),
      (
        "browser-control",
        """
        ---
        name: Browser Control
        description: Visually drive Chrome through the Dood Browser extension (animated Dood cursor, refs map, tabs, forms, overlays, screenshots).
        ---
        # Browser Control (Dood)

        1. Use `browser` with the numbered-refs loop (no screenshot needed for navigation):
           - `browser(action="navigate", url="...")` to open a new URL in the Dood tab group.
           - `browser(action="read")` to map interactive elements (`ref_1`, `ref_2`, ...) and visible page text.
           - `browser(action="find", text="...")` on dense pages to filter matching refs quickly.
           - `browser(action="click", ref=N)` or `browser(action="fill", ref=N, text="...")` or `browser(action="key", key="Enter", ref=N)`.
        2. Refs reset after any navigation or DOM replacement: always call `read` again before clicking stale refs.
        3. For an already-open tab the user mentions ("my open tab", "the page I'm on"), call `browser(action="tabs")` then `browser(action="select", tab_id=...)` instead of `navigate`.
        4. If a click seems to do nothing, call `browser(action="overlays")` to inspect modals or banners. Never blindly accept a cookie consent banner; prefer "Reject all" / "Refuser tout", or ask the user.
        5. Never bypass CAPTCHAs or anti-bot verification gates; stop and let the user complete them in Chrome.
        6. Respect any `user_steering` or `user_stopped` signal returned from the on-page Dood HUD immediately.
        7. Call `browser(action="close")` when finished so Chrome detaches cleanly and returns any adopted tab.
        """
      ),
      (
        "computer-control",
        """
        ---
        name: Computer Control
        description: Drive native macOS desktop apps visually with Accessibility refs, Vision OCR, screenshots, smooth mouse glides, keyboard and window management.
        ---
        # Computer Control (macOS)

        Use `computer` for native macOS applications, system dialogs and installers. For web pages, always prefer `browser`.

        1. Fast accessibility path (zero screenshot needed):
           - `computer(action="windows")` lists open windows, their app, bounds and screen rank.
           - `computer(action="focus_window", window="...")` brings the target app to the front.
           - `computer(action="read")` or `computer(action="find", text="...")` maps macOS Accessibility controls (`ref_1`, `ref_2`, ...) and static text.
           - Act with `left_click(ref=N)`, `fill(ref=N, text="...")`, or `focus(ref=N)`. Sliders must use `fill` with a number, never `left_click`.
        2. Vision & pixel path (for custom canvases, games or non-AX UIs):
           - Call `computer(action="screenshot")` first (returns the image for vision models plus Vision OCR text with exact `(x, y)` coordinates).
           - All subsequent `x, y` coordinates refer to that last screenshot's pixel grid (multi-monitor and Retina scaling are converted automatically).
        3. Window & input actions: `move_window`, `minimize_window`, `maximize_window`, `restore_window`, `close_window`, `mouse_move`, `left_click`, `right_click`, `double_click`, `triple_click`, `middle_click`, `left_click_drag`, `scroll`, `type`, `key` (`Command+c`, `Return`, `Escape`, `Tab`, `Shift+Tab`), `wait`, `release_all`.
        4. Safety boundaries:
           - Dood's own windows are strictly off-limits.
           - If the user moves the mouse manually (`human_takeover: true`) or presses `Ctrl+Option+Shift+H` / Stop (`aborted: true`), stop immediately and inform the user instead of fighting them.
        """
      ),
    ]
    for (slug, body) in starters {
      let dir = root.appendingPathComponent(slug)
      let file = dir.appendingPathComponent("SKILL.md")
      let existing = try? String(contentsOf: file, encoding: .utf8)
      let shouldWrite: Bool
      if existing == nil {
        shouldWrite = true
      } else if body.contains("<!-- dood-skill:v2 -->"),
        let cur = existing, !cur.contains("<!-- dood-skill:v2 -->"),
        cur.contains("# Web Research") || cur.contains("# Deep Research Synthesis")
          || cur.contains("# Mac Automation")
      {
        shouldWrite = true
      } else {
        shouldWrite = false
      }
      if shouldWrite {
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
