import AppKit
import Foundation

struct OAuthTokenRecord: Codable, Sendable {
  var accessToken: String
  var refreshToken: String
  var expiresAt: Int64?
  var account: String?
}

final class ProviderAuthManager: @unchecked Sendable {
  static let shared = ProviderAuthManager()

  static let codexClientID = "app_EMoamEEZ73f0CkXaXp7hrann"
  static let codexIssuer = "https://auth.openai.com"
  static let codexTokenURL = "https://auth.openai.com/oauth/token"
  static let codexBaseURL = "https://chatgpt.com/backend-api/codex"
  static let codexClientVersion = "0.162.1"

  static let xaiClientID = "b1a00492-073a-47ea-816f-4c329264a828"
  static let xaiDeviceURL = "https://auth.x.ai/oauth2/device/code"
  static let xaiTokenURL = "https://auth.x.ai/oauth2/token"
  static let xaiUserInfoURL = "https://auth.x.ai/oauth2/userinfo"
  static let xaiScopes = "openid profile email offline_access grok-cli:access api:access"
  static let xaiBaseURL = "https://api.x.ai/v1"

  private let lock = NSLock()
  private var oauthTasks = [String: Task<Void, Never>]()

  // MARK: - Per-Provider API Keys (Keychain)

  static func keyAccount(for providerId: String) -> String {
    let clean = providerId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    return clean.isEmpty ? "provider-api-key" : "provider-key-\(clean)"
  }

  static func saveAPIKey(_ secret: String, providerId: String) -> Bool {
    KeychainStore.save(secret, account: keyAccount(for: providerId))
  }

  static func loadAPIKey(providerId: String) -> String? {
    let clean = providerId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if let direct = KeychainStore.load(account: keyAccount(for: clean)),
      !direct.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    {
      return direct.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    // Backwards compatibility with single-key installs (DeepSeek / default)
    if clean.isEmpty || clean == "deepseek" || clean == "default" {
      if let legacy = KeychainStore.load(),
        !legacy.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      {
        return legacy.trimmingCharacters(in: .whitespacesAndNewlines)
      }
    }
    return nil
  }

  static func deleteAPIKey(providerId: String) {
    let clean = providerId.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    KeychainStore.delete(account: keyAccount(for: clean))
    if clean.isEmpty || clean == "deepseek" || clean == "default" {
      KeychainStore.delete()
    }
  }

  static func authStatusSnapshot(providerIds: [String]) -> [String: Any] {
    var apiKeys = [String: Bool]()
    let ids = Set(providerIds + ["deepseek", "openai", "anthropic", "xai", "gemini", "openrouter", "groq", "custom"])
    for id in ids {
      apiKeys[id] = loadAPIKey(providerId: id) != nil
    }
    let codexRec = loadOAuthRecord(account: "oauth-codex") ?? importCodexCLITokens()
    let xaiRec = loadOAuthRecord(account: "oauth-xai") ?? importXaiCLITokens()
    return [
      "apiKeys": apiKeys,
      "hasLegacyKey": KeychainStore.hasKey(),
      "oauth": [
        "codex": [
          "connected": codexRec != nil,
          "account": codexRec?.account ?? "",
        ],
        "xai": [
          "connected": xaiRec != nil,
          "account": xaiRec?.account ?? "",
        ],
      ],
    ]
  }

  // MARK: - JWT Helpers

  static func decodeJWTClaims(_ token: String) -> [String: Any]? {
    let parts = token.split(separator: ".")
    guard parts.count >= 2 else { return nil }
    var base64 = String(parts[1])
      .replacingOccurrences(of: "-", with: "+")
      .replacingOccurrences(of: "_", with: "/")
    let rem = base64.count % 4
    if rem > 0 { base64 += String(repeating: "=", count: 4 - rem) }
    guard let data = Data(base64Encoded: base64),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    return obj
  }

  static func isTokenExpiring(_ token: String, expiresAt: Int64? = nil, skewSeconds: Int64 = 120) -> Bool {
    let now = Int64(Date().timeIntervalSince1970)
    if let exp = expiresAt {
      return now + skewSeconds >= exp
    }
    if let claims = decodeJWTClaims(token), let exp = claims["exp"] as? NSNumber {
      return now + skewSeconds >= exp.int64Value
    }
    return false
  }

  static func codexAccountID(from accessToken: String) -> String? {
    guard let claims = decodeJWTClaims(accessToken),
      let auth = claims["https://api.openai.com/auth"] as? [String: Any],
      let acct = auth["chatgpt_account_id"] as? String, !acct.isEmpty
    else { return nil }
    return acct
  }

  static func codexAccountLabel(from accessToken: String) -> String {
    guard let claims = decodeJWTClaims(accessToken) else { return "ChatGPT" }
    if let profile = claims["https://api.openai.com/profile"] as? [String: Any],
      let email = profile["email"] as? String, !email.isEmpty
    {
      return email
    }
    for key in ["email", "preferred_username", "name", "sub"] {
      if let v = claims[key] as? String, !v.isEmpty { return v }
    }
    return "ChatGPT"
  }

  static func codexHeaders(accessToken: String) -> [String: String] {
    var headers = [
      "User-Agent": "codex_cli_rs/\(codexClientVersion) (Dood)",
      "originator": "codex_cli_rs",
    ]
    if let acct = codexAccountID(from: accessToken) {
      headers["ChatGPT-Account-ID"] = acct
    }
    return headers
  }

  // MARK: - OAuth Storage (Keychain + Read-Only CLI Import)

  static func saveOAuthRecord(_ record: OAuthTokenRecord, account: String) {
    if let data = try? JSONEncoder().encode(record),
      let json = String(data: data, encoding: .utf8)
    {
      _ = KeychainStore.save(json, account: account)
    }
  }

  static func loadOAuthRecord(account: String) -> OAuthTokenRecord? {
    guard let raw = KeychainStore.load(account: account),
      let data = raw.data(using: .utf8),
      let rec = try? JSONDecoder().decode(OAuthTokenRecord.self, from: data),
      !rec.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else { return nil }
    return rec
  }

  static func signOutOAuth(provider: String) {
    let account = provider == "codex" ? "oauth-codex" : "oauth-xai"
    KeychainStore.delete(account: account)
  }

  static func importCodexCLITokens() -> OAuthTokenRecord? {
    let home = FileManager.default.homeDirectoryForCurrentUser
    let candidates = [
      home.appendingPathComponent(".codex/auth.json"),
    ]
    for url in candidates {
      guard let data = try? Data(contentsOf: url),
        let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { continue }
      let tokensObj: [String: Any]?
      if let providers = root["providers"] as? [String: Any],
        let codex = providers["openai-codex"] as? [String: Any],
        let t = codex["tokens"] as? [String: Any]
      {
        tokensObj = t
      } else {
        tokensObj = root["tokens"] as? [String: Any]
      }
      guard let t = tokensObj,
        let access = (t["access_token"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
        !access.isEmpty
      else { continue }
      let refresh = (t["refresh_token"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      if isTokenExpiring(access, skewSeconds: 0) && refresh.isEmpty { continue }
      return OAuthTokenRecord(
        accessToken: access,
        refreshToken: refresh,
        expiresAt: nil,
        account: codexAccountLabel(from: access))
    }
    return nil
  }

  static func importXaiCLITokens() -> OAuthTokenRecord? {
    let home = FileManager.default.homeDirectoryForCurrentUser
    let candidates = [
      home.appendingPathComponent(".grok/auth.json"),
    ]
    for url in candidates {
      guard let data = try? Data(contentsOf: url),
        let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { continue }
      let src: [String: Any]?
      if let providers = root["providers"] as? [String: Any],
        let xai = providers["xai-oauth"] as? [String: Any],
        let t = xai["tokens"] as? [String: Any]
      {
        src = t
      } else if let t = root["tokens"] as? [String: Any] {
        src = t
      } else {
        src = root
      }
      guard let t = src,
        let access = (t["access_token"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
        !access.isEmpty
      else { continue }
      let refresh = (t["refresh_token"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let expiresAt = (t["expires_at"] as? NSNumber)?.int64Value
      if isTokenExpiring(access, expiresAt: expiresAt, skewSeconds: 0) && refresh.isEmpty {
        continue
      }
      var label = (t["account"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
      if label?.isEmpty != false, let claims = decodeJWTClaims(access) {
        for key in ["email", "preferred_username", "name", "sub"] {
          if let v = claims[key] as? String, !v.isEmpty {
            label = v
            break
          }
        }
      }
      return OAuthTokenRecord(
        accessToken: access,
        refreshToken: refresh,
        expiresAt: expiresAt,
        account: label ?? "SuperGrok")
    }
    return nil
  }

  // MARK: - Token Resolution & Auto-Refresh

  static func resolveCodexAccessToken() async throws -> String {
    guard let rec = loadOAuthRecord(account: "oauth-codex") ?? importCodexCLITokens() else {
      throw NSError(
        domain: "DoodAuth", code: 401,
        userInfo: [NSLocalizedDescriptionKey: "Codex OAuth not connected. Sign in from Settings > AI & Providers."])
    }
    if !isTokenExpiring(rec.accessToken, skewSeconds: 120) {
      return rec.accessToken
    }
    guard !rec.refreshToken.isEmpty else {
      throw NSError(
        domain: "DoodAuth", code: 401,
        userInfo: [NSLocalizedDescriptionKey: "Codex session expired. Sign in again in Settings."])
    }
    var req = URLRequest(url: URL(string: codexTokenURL)!)
    req.httpMethod = "POST"
    req.timeoutInterval = 20
    req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    req.setValue("application/json", forHTTPHeaderField: "Accept")
    req.httpBody = formBody([
      ("grant_type", "refresh_token"),
      ("refresh_token", rec.refreshToken),
      ("client_id", codexClientID),
    ])
    let (data, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard status >= 200 && status < 300,
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let access = obj["access_token"] as? String, !access.isEmpty
    else {
      if let imported = importCodexCLITokens(), !isTokenExpiring(imported.accessToken, skewSeconds: 0) {
        saveOAuthRecord(imported, account: "oauth-codex")
        return imported.accessToken
      }
      throw NSError(
        domain: "DoodAuth", code: status,
        userInfo: [NSLocalizedDescriptionKey: "Codex token refresh failed (HTTP \(status)). Sign in again."])
    }
    let nextRefresh = (obj["refresh_token"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? rec.refreshToken
    let updated = OAuthTokenRecord(
      accessToken: access,
      refreshToken: nextRefresh,
      expiresAt: nil,
      account: codexAccountLabel(from: access))
    saveOAuthRecord(updated, account: "oauth-codex")
    return updated.accessToken
  }

  static func resolveXaiAccessToken() async throws -> String {
    guard let rec = loadOAuthRecord(account: "oauth-xai") ?? importXaiCLITokens() else {
      throw NSError(
        domain: "DoodAuth", code: 401,
        userInfo: [NSLocalizedDescriptionKey: "SuperGrok OAuth not connected. Sign in from Settings > AI & Providers."])
    }
    if !isTokenExpiring(rec.accessToken, expiresAt: rec.expiresAt, skewSeconds: 120) {
      return rec.accessToken
    }
    guard !rec.refreshToken.isEmpty else {
      throw NSError(
        domain: "DoodAuth", code: 401,
        userInfo: [NSLocalizedDescriptionKey: "SuperGrok session expired. Sign in again in Settings."])
    }
    var req = URLRequest(url: URL(string: xaiTokenURL)!)
    req.httpMethod = "POST"
    req.timeoutInterval = 20
    req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    req.setValue("application/json", forHTTPHeaderField: "Accept")
    req.httpBody = formBody([
      ("grant_type", "refresh_token"),
      ("refresh_token", rec.refreshToken),
      ("client_id", xaiClientID),
    ])
    let (data, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard status >= 200 && status < 300,
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let access = obj["access_token"] as? String, !access.isEmpty
    else {
      if let imported = importXaiCLITokens(), !isTokenExpiring(imported.accessToken, expiresAt: imported.expiresAt, skewSeconds: 0) {
        saveOAuthRecord(imported, account: "oauth-xai")
        return imported.accessToken
      }
      throw NSError(
        domain: "DoodAuth", code: status,
        userInfo: [NSLocalizedDescriptionKey: "SuperGrok token refresh failed (HTTP \(status)). Sign in again."])
    }
    let nextRefresh = (obj["refresh_token"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? rec.refreshToken
    let expiresIn = (obj["expires_in"] as? NSNumber)?.int64Value
    let expiresAt = expiresIn.map { Int64(Date().timeIntervalSince1970) + $0 }
    let updated = OAuthTokenRecord(
      accessToken: access,
      refreshToken: nextRefresh,
      expiresAt: expiresAt,
      account: rec.account)
    saveOAuthRecord(updated, account: "oauth-xai")
    return updated.accessToken
  }

  // MARK: - Interactive Device Code OAuth Flows

  func cancelOAuth(provider: String) {
    let task = lock.withLock { oauthTasks.removeValue(forKey: provider) }
    task?.cancel()
  }

  func startOAuth(provider: String, onEvent: @escaping ([String: Any]) -> Void) {
    cancelOAuth(provider: provider)
    let task = Task { [weak self] in
      defer {
        _ = self?.lock.withLock { self?.oauthTasks.removeValue(forKey: provider) }
      }
      if provider == "codex" {
        await self?.runCodexDeviceLogin(onEvent: onEvent)
      } else if provider == "xai" {
        await self?.runXaiDeviceLogin(onEvent: onEvent)
      } else {
        onEvent(["provider": provider, "status": "error", "error": "Unsupported OAuth provider"])
      }
    }
    lock.withLock { oauthTasks[provider] = task }
  }

  private func runCodexDeviceLogin(onEvent: @escaping ([String: Any]) -> Void) async {
    do {
      var initReq = URLRequest(url: URL(string: "\(Self.codexIssuer)/api/accounts/deviceauth/usercode")!)
      initReq.httpMethod = "POST"
      initReq.timeoutInterval = 15
      initReq.setValue("application/json", forHTTPHeaderField: "Content-Type")
      initReq.httpBody = try JSONSerialization.data(withJSONObject: ["client_id": Self.codexClientID])
      let (initData, initResp) = try await URLSession.shared.data(for: initReq)
      let initStatus = (initResp as? HTTPURLResponse)?.statusCode ?? 0
      guard initStatus >= 200 && initStatus < 300,
        let dev = try? JSONSerialization.jsonObject(with: initData) as? [String: Any],
        let userCode = dev["user_code"] as? String, !userCode.isEmpty,
        let deviceAuthId = dev["device_auth_id"] as? String, !deviceAuthId.isEmpty
      else {
        onEvent(["provider": "codex", "status": "error", "error": "Device code request failed (HTTP \(initStatus))"])
        return
      }
      let interval = max(3, (dev["interval"] as? NSNumber)?.intValue ?? 5)
      let verifyURL = "\(Self.codexIssuer)/codex/device"
      onEvent([
        "provider": "codex",
        "status": "code",
        "url": verifyURL,
        "code": userCode,
      ])
      if let u = URL(string: verifyURL) {
        await MainActor.run { _ = NSWorkspace.shared.open(u) }
      }

      let deadline = Date().addingTimeInterval(15 * 60)
      var authCode = ""
      var verifier = ""
      while Date() < deadline {
        try await Task.sleep(nanoseconds: UInt64(interval) * 1_000_000_000)
        if Task.isCancelled {
          onEvent(["provider": "codex", "status": "cancelled"])
          return
        }
        var pollReq = URLRequest(url: URL(string: "\(Self.codexIssuer)/api/accounts/deviceauth/token")!)
        pollReq.httpMethod = "POST"
        pollReq.timeoutInterval = 15
        pollReq.setValue("application/json", forHTTPHeaderField: "Content-Type")
        pollReq.httpBody = try JSONSerialization.data(withJSONObject: [
          "device_auth_id": deviceAuthId,
          "user_code": userCode,
        ])
        let (pollData, pollResp) = try await URLSession.shared.data(for: pollReq)
        let code = (pollResp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 200,
          let obj = try? JSONSerialization.jsonObject(with: pollData) as? [String: Any],
          let a = obj["authorization_code"] as? String, !a.isEmpty,
          let v = obj["code_verifier"] as? String, !v.isEmpty
        {
          authCode = a
          verifier = v
          break
        }
        if code == 403 || code == 404 { continue }
        onEvent(["provider": "codex", "status": "error", "error": "Polling failed (HTTP \(code))"])
        return
      }
      guard !authCode.isEmpty else {
        onEvent(["provider": "codex", "status": "error", "error": "Sign-in code expired."])
        return
      }
      var exReq = URLRequest(url: URL(string: Self.codexTokenURL)!)
      exReq.httpMethod = "POST"
      exReq.timeoutInterval = 15
      exReq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
      exReq.httpBody = Self.formBody([
        ("grant_type", "authorization_code"),
        ("code", authCode),
        ("redirect_uri", "\(Self.codexIssuer)/deviceauth/callback"),
        ("client_id", Self.codexClientID),
        ("code_verifier", verifier),
      ])
      let (exData, exResp) = try await URLSession.shared.data(for: exReq)
      let exCode = (exResp as? HTTPURLResponse)?.statusCode ?? 0
      guard exCode >= 200 && exCode < 300,
        let tok = try? JSONSerialization.jsonObject(with: exData) as? [String: Any],
        let access = tok["access_token"] as? String, !access.isEmpty
      else {
        onEvent(["provider": "codex", "status": "error", "error": "Token exchange failed (HTTP \(exCode))"])
        return
      }
      let refresh = (tok["refresh_token"] as? String) ?? ""
      let account = Self.codexAccountLabel(from: access)
      let record = OAuthTokenRecord(
        accessToken: access, refreshToken: refresh, expiresAt: nil, account: account)
      Self.saveOAuthRecord(record, account: "oauth-codex")
      onEvent(["provider": "codex", "status": "connected", "account": account])
    } catch is CancellationError {
      onEvent(["provider": "codex", "status": "cancelled"])
    } catch {
      onEvent(["provider": "codex", "status": "error", "error": error.localizedDescription])
    }
  }

  private func runXaiDeviceLogin(onEvent: @escaping ([String: Any]) -> Void) async {
    do {
      var initReq = URLRequest(url: URL(string: Self.xaiDeviceURL)!)
      initReq.httpMethod = "POST"
      initReq.timeoutInterval = 15
      initReq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
      initReq.setValue("application/json", forHTTPHeaderField: "Accept")
      initReq.httpBody = Self.formBody([
        ("client_id", Self.xaiClientID),
        ("scope", Self.xaiScopes),
      ])
      let (initData, initResp) = try await URLSession.shared.data(for: initReq)
      let initStatus = (initResp as? HTTPURLResponse)?.statusCode ?? 0
      guard initStatus >= 200 && initStatus < 300,
        let dev = try? JSONSerialization.jsonObject(with: initData) as? [String: Any],
        let deviceCode = dev["device_code"] as? String, !deviceCode.isEmpty,
        let userCode = dev["user_code"] as? String, !userCode.isEmpty
      else {
        onEvent(["provider": "xai", "status": "error", "error": "xAI device code request failed (HTTP \(initStatus))"])
        return
      }
      let verifyURL =
        (dev["verification_uri_complete"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        ?? (dev["verification_uri"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        ?? "https://accounts.x.ai/oauth2/device"
      var interval = max(3, (dev["interval"] as? NSNumber)?.intValue ?? 5)
      let expiresIn = min(1800, max(60, (dev["expires_in"] as? NSNumber)?.intValue ?? 900))
      onEvent([
        "provider": "xai",
        "status": "code",
        "url": verifyURL,
        "code": userCode,
      ])
      if let u = URL(string: verifyURL) {
        await MainActor.run { _ = NSWorkspace.shared.open(u) }
      }

      let deadline = Date().addingTimeInterval(Double(expiresIn))
      while Date() < deadline {
        try await Task.sleep(nanoseconds: UInt64(interval) * 1_000_000_000)
        if Task.isCancelled {
          onEvent(["provider": "xai", "status": "cancelled"])
          return
        }
        var pollReq = URLRequest(url: URL(string: Self.xaiTokenURL)!)
        pollReq.httpMethod = "POST"
        pollReq.timeoutInterval = 15
        pollReq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        pollReq.setValue("application/json", forHTTPHeaderField: "Accept")
        pollReq.httpBody = Self.formBody([
          ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
          ("device_code", deviceCode),
          ("client_id", Self.xaiClientID),
        ])
        let (pollData, pollResp) = try await URLSession.shared.data(for: pollReq)
        let code = (pollResp as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 200 && code < 300,
          let tok = try? JSONSerialization.jsonObject(with: pollData) as? [String: Any],
          let access = tok["access_token"] as? String, !access.isEmpty
        {
          let refresh = (tok["refresh_token"] as? String) ?? ""
          let expIn = (tok["expires_in"] as? NSNumber)?.int64Value
          let expiresAt = expIn.map { Int64(Date().timeIntervalSince1970) + $0 }
          let account = await Self.fetchXaiAccountLabel(accessToken: access) ?? "SuperGrok"
          let record = OAuthTokenRecord(
            accessToken: access, refreshToken: refresh, expiresAt: expiresAt, account: account)
          Self.saveOAuthRecord(record, account: "oauth-xai")
          onEvent(["provider": "xai", "status": "connected", "account": account])
          return
        }
        if let errObj = try? JSONSerialization.jsonObject(with: pollData) as? [String: Any],
          let err = errObj["error"] as? String
        {
          if err == "authorization_pending" { continue }
          if err == "slow_down" {
            interval = min(30, interval + 5)
            continue
          }
          onEvent(["provider": "xai", "status": "error", "error": errObj["error_description"] as? String ?? err])
          return
        }
        if code == 429 {
          interval = min(30, interval + 5)
          continue
        }
        onEvent(["provider": "xai", "status": "error", "error": "xAI OAuth polling failed (HTTP \(code))"])
        return
      }
      onEvent(["provider": "xai", "status": "error", "error": "SuperGrok sign-in expired."])
    } catch is CancellationError {
      onEvent(["provider": "xai", "status": "cancelled"])
    } catch {
      onEvent(["provider": "xai", "status": "error", "error": error.localizedDescription])
    }
  }

  private static func fetchXaiAccountLabel(accessToken: String) async -> String? {
    if let claims = decodeJWTClaims(accessToken) {
      for key in ["email", "preferred_username", "name", "sub"] {
        if let v = claims[key] as? String, !v.isEmpty { return v }
      }
    }
    guard let url = URL(string: xaiUserInfoURL) else { return nil }
    var req = URLRequest(url: url)
    req.timeoutInterval = 6
    req.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
    req.setValue("application/json", forHTTPHeaderField: "Accept")
    guard let (data, resp) = try? await URLSession.shared.data(for: req),
      (resp as? HTTPURLResponse)?.statusCode == 200,
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    for key in ["email", "preferred_username", "name", "sub"] {
      if let v = obj[key] as? String, !v.isEmpty { return v }
    }
    return nil
  }

  // MARK: - Dynamic Model Discovery

  static func discoverModels(
    providerId: String,
    kind: String,
    authMode: String,
    baseURL: String,
    inlineKey: String?
  ) async -> [String: Any] {
    do {
      let trimmedBase = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
        .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      if kind == "codex" || authMode == "oauth-codex" {
        let token = try await resolveCodexAccessToken()
        let base = trimmedBase.contains("backend-api/codex") ? trimmedBase : codexBaseURL
        let url = URL(string: "\(base)/models?client_version=\(codexClientVersion)")!
        var req = URLRequest(url: url)
        req.timeoutInterval = 12
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        for (k, v) in codexHeaders(accessToken: token) { req.setValue(v, forHTTPHeaderField: k) }
        let (data, resp) = try await URLSession.shared.data(for: req)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard status >= 200 && status < 300,
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return ["ok": false, "error": "HTTP \(status)"] }
        return ["ok": true, "models": parseCodexModelList(obj)]
      }

      if kind == "anthropic" {
        let key = (inlineKey?.isEmpty == false ? inlineKey! : loadAPIKey(providerId: providerId)) ?? ""
        guard !key.isEmpty else { return ["ok": false, "error": "Missing Anthropic API key"] }
        let base = trimmedBase.isEmpty ? "https://api.anthropic.com" : trimmedBase
        let urlStr = base.hasSuffix("/v1") ? "\(base)/models" : "\(base)/v1/models"
        var req = URLRequest(url: URL(string: urlStr)!)
        req.timeoutInterval = 12
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        let (data, resp) = try await URLSession.shared.data(for: req)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard status >= 200 && status < 300,
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return ["ok": false, "error": "HTTP \(status)"] }
        return ["ok": true, "models": parseCodexModelList(obj)]
      }

      // Ollama native /api/tags fallback first when pointing at port 11434
      if providerId == "ollama" || trimmedBase.contains(":11434") {
        let rootBase = trimmedBase.hasSuffix("/v1") ? String(trimmedBase.dropLast(3)) : trimmedBase
        if let tagsURL = URL(string: "\(rootBase)/api/tags") {
          var req = URLRequest(url: tagsURL)
          req.timeoutInterval = 8
          if let (data, resp) = try? await URLSession.shared.data(for: req),
            (resp as? HTTPURLResponse)?.statusCode == 200,
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
          {
            let models = parseModelList(obj)
            if !models.isEmpty { return ["ok": true, "models": models] }
          }
        }
      }

      // OpenAI-compatible /v1/models (OpenAI, DeepSeek, xAI/SuperGrok, Gemini, OpenRouter, Groq, LM Studio)
      let token: String
      if authMode == "oauth-xai" {
        token = try await resolveXaiAccessToken()
      } else {
        token = (inlineKey?.isEmpty == false ? inlineKey! : loadAPIKey(providerId: providerId)) ?? ""
      }
      let modelsURLStr: String
      if trimmedBase.hasSuffix("/models") {
        modelsURLStr = trimmedBase
      } else if trimmedBase.hasSuffix("/v1") || trimmedBase.hasSuffix("/openai") {
        modelsURLStr = "\(trimmedBase)/models"
      } else {
        modelsURLStr = "\(trimmedBase)/v1/models"
      }
      guard let url = URL(string: modelsURLStr) else {
        return ["ok": false, "error": "Invalid URL"]
      }
      var req = URLRequest(url: url)
      req.timeoutInterval = 12
      req.setValue("application/json", forHTTPHeaderField: "Accept")
      if !token.isEmpty {
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
      }
      let (data, resp) = try await URLSession.shared.data(for: req)
      let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
      guard status >= 200 && status < 300,
        let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { return ["ok": false, "error": "HTTP \(status)"] }
      return ["ok": true, "models": parseModelList(obj)]
    } catch {
      return ["ok": false, "error": error.localizedDescription]
    }
  }

  /// Parses `GET /backend-api/codex/models` identically to codex-rs / LaRuche:
  /// keeps `supported_in_api != false`, filters `visibility == "list"` (with fallback),
  /// sorts by ascending `priority`, and deduplicates slugs.
  static func parseCodexModelList(_ obj: [String: Any]) -> [String] {
    guard let entries = obj["models"] as? [[String: Any]] else {
      return parseModelList(obj)
    }
    func collect(onlyListed: Bool) -> [(priority: Int, idx: Int, slug: String)] {
      var rows = [(priority: Int, idx: Int, slug: String)]()
      for (idx, item) in entries.enumerated() {
        if let supported = item["supported_in_api"] as? Bool, !supported { continue }
        guard let raw = (item["slug"] as? String) ?? (item["id"] as? String) else { continue }
        let slug = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if slug.isEmpty { continue }
        if onlyListed, let vis = item["visibility"] as? String, vis != "list" { continue }
        let prio = item["priority"] as? Int ?? Int.max
        rows.append((priority: prio, idx: idx, slug: slug))
      }
      return rows
    }
    var rows = collect(onlyListed: true)
    if rows.isEmpty { rows = collect(onlyListed: false) }
    rows.sort { a, b in
      if a.priority != b.priority { return a.priority < b.priority }
      return a.idx < b.idx
    }
    var out = [String]()
    for row in rows where !out.contains(row.slug) {
      out.append(row.slug)
    }
    return Array(out.prefix(60))
  }

  static func parseModelList(_ obj: [String: Any]) -> [String] {
    var out = [String]()
    let entries = (obj["data"] as? [[String: Any]]) ?? (obj["models"] as? [[String: Any]]) ?? []
    for item in entries {
      if let supported = item["supported_in_api"] as? Bool, !supported { continue }
      let raw = (item["slug"] as? String) ?? (item["id"] as? String) ?? (item["name"] as? String) ?? ""
      let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        .replacingOccurrences(of: "models/", with: "")
      if clean.isEmpty { continue }
      let lower = clean.lowercased()
      if lower.contains("embed") || lower.contains("whisper") || lower.contains("tts")
        || lower.contains("dall-e") || lower.contains("imagine") || lower.contains("image")
        || lower.contains("video") || lower.contains("moderation")
      {
        continue
      }
      if !out.contains(clean) { out.append(clean) }
    }
    return Array(out.prefix(60))
  }

  static func formBody(_ pairs: [(String, String)]) -> Data {
    let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))
    let encoded = pairs.map { k, v in
      let ek = k.addingPercentEncoding(withAllowedCharacters: allowed) ?? k
      let ev = v.addingPercentEncoding(withAllowedCharacters: allowed) ?? v
      return "\(ek)=\(ev)"
    }.joined(separator: "&")
    return Data(encoded.utf8)
  }
}
