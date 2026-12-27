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

  static func ensureDefaults() {
    let fm = FileManager.default
    let root = rootURL
    let existing = (try? fm.contentsOfDirectory(atPath: root.path)) ?? []
    guard existing.filter({ !$0.hasPrefix(".") }).isEmpty else { return }

    let starters: [(String, String)] = [
      (
        "dev-workflow",
        """
        ---
        name: Dev Workflow
        description: Read code before editing, make surgical edit_file patches, inspect git diff and run tests.
        ---
        # Dev Workflow

        1. Inspect the workspace with `list_files` and `search_files` before making changes.
        2. Read relevant files with `read_file` to match existing style and conventions.
        3. Prefer `edit_file` over `write_file` when modifying existing files.
        4. After edits, verify with `git_diff` and run tests or build checks with `run_shell`.
        5. Keep commits clean and never include secrets in code or logs.
        """
      ),
      (
        "web-research",
        """
        ---
        name: Web Research
        description: Search multiple sources, fetch primary pages, verify dates and cite clickable links.
        ---
        # Web Research

        1. Run focused `web_search` queries for the core topic and primary sources.
        2. Fetch only the 2-3 highest-signal pages with `web_fetch` to keep context compact.
        3. Cross-check dates, numbers and claims across sources.
        4. Present a crisp structured synthesis with clickable Markdown links `[title](https://...)`.
        """
      ),
    ]
    for (slug, body) in starters {
      let dir = root.appendingPathComponent(slug)
      try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
      try? body.write(
        to: dir.appendingPathComponent("SKILL.md"), atomically: true, encoding: .utf8)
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
