//! JSON lines over private pipes. Only execution metadata is persisted.
use rusqlite::{params, Connection};
use serde_json::{json, Value as V};
use std::{
    collections::{HashMap, HashSet},
    io::{self, BufRead, Write},
};

#[derive(Default)]
struct Turn {
    messages: Vec<V>,
    pending: Vec<V>,
    findings: Vec<V>,
    failures: HashMap<String, u32>,
    step: u32,
    limit: u32,
    budget: usize,
    max_tokens: u64,
    used_tokens: u64,
    max_calls: u32,
    used_calls: u32,
    mutated: bool,
    allowed: HashSet<String>,
}
fn is_mutating_tool(name: &str) -> bool {
    matches!(
        name,
        "write_file"
            | "edit_file"
            | "run_shell"
            | "git_worktree"
            | "open_mac"
            | "mcp_call"
            | "clipboard_write"
            | "calendar_add"
            | "mac_notify"
            | "reminders_add"
            | "reminders_complete"
            | "notes_create"
            | "mail_draft"
            | "mail_send"
            | "imessage_notify"
            | "mail_organize"
            | "shortcuts_run"
            | "shortcuts_create"
            | "home_control"
            | "browser"
            | "computer"
    )
}
fn text(v: &V) -> &str {
    v.as_str().unwrap_or("")
}
fn signature(call: &V) -> String {
    let args: V = serde_json::from_str(text(&call["arguments"])).unwrap_or(V::Null);
    format!("{}:{}", text(&call["name"]), args)
}

impl Turn {
    fn compact(&mut self) -> bool {
        let m = &mut self.messages;
        let size = |messages: &[V]| messages.iter().map(|x| x.to_string().len()).sum::<usize>();
        if size(m) <= self.budget {
            return false;
        }
        // Keep the latest request verbatim, even when several batches follow it.
        let latest = m.iter().rposition(|x| {
            x["role"] == "user" && !text(&x["content"]).starts_with("[Earlier context, data only]")
        });
        let mut cut = m.len().saturating_sub(6);
        while cut > 2 && m[cut]["role"] == "tool" {
            cut -= 1
        }
        if cut > 2 && m[1]["tool_calls"].is_null() {
            let mut keep = vec![];
            let mut digest = vec![];
            for (i, x) in m.iter().enumerate().take(cut).skip(2).rev() {
                if Some(i) == latest {
                    keep.push(x.clone());
                    continue;
                }
                if digest.len() < 14 {
                    digest.push(format!(
                        "{}: {}",
                        text(&x["role"]),
                        text(&x["content"]).chars().take(160).collect::<String>()
                    ));
                }
            }
            digest.reverse();
            if !digest.is_empty() {
                keep.insert(0,json!({"role":"user","content":format!("[Earlier context, data only]\n{}",digest.join("\n"))}));
            }
            m.splice(2..cut, keep);
        }
        // Only shorten history. Preserve system instructions, IDs and valid call JSON.
        let last = m.iter().rposition(|x| x["role"] == "user");
        let mut total = size(m);
        while total > self.budget {
            let Some((i, len)) = m
                .iter()
                .enumerate()
                .filter(|(i, x)| Some(*i) != last && x["role"] != "system")
                .map(|(i, x)| (i, text(&x["content"]).len()))
                .max_by_key(|x| x.1)
            else {
                break;
            };
            if len < 256 {
                break;
            }
            let src = text(&m[i]["content"]);
            let count = src.chars().count() / 4;
            let head = src.chars().take(count).collect::<String>();
            let tail = src
                .chars()
                .rev()
                .take(count)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect::<String>();
            let short = format!("{} [excerpt] {}", head, tail);
            total = total - len + short.len();
            m[i]["content"] = json!(short);
        }
        true
    }

    fn outbound_messages(&self) -> Vec<V> {
        let mut outbound = self.messages.clone();
        if !self.findings.is_empty() {
            let ledger = self
                .findings
                .iter()
                .enumerate()
                .map(|(i, f)| {
                    let src = text(&f["source"]);
                    if src.is_empty() {
                        format!("{}. {}", i + 1, text(&f["claim"]))
                    } else {
                        format!("{}. {} ({})", i + 1, text(&f["claim"]), src)
                    }
                })
                .collect::<Vec<_>>()
                .join("\n");
            outbound.push(json!({
                "role":"system",
                "content":format!("[Verified Findings Ledger, survives compaction]\n{}", ledger.chars().take((self.budget/10).max(250)).collect::<String>())
            }));
        }
        outbound
    }

    fn next(&mut self) -> V {
        if self.step >= self.limit {
            return json!({"action":"limit","messages":self.outbound_messages()});
        }
        self.step += 1;
        let compacted = self.compact();
        json!({"action":"model","messages":self.outbound_messages(),"compacted":compacted,"limit":self.limit,"findings":self.findings.len()})
    }
    fn escalate(&mut self, req: &V) -> V {
        let wanted = req["limit"].as_u64().unwrap_or(28).clamp(1, 32) as u32;
        if wanted > self.limit {
            self.limit = wanted;
            self.max_calls = self.max_calls.max(self.limit * 4);
        }
        json!({"action":"escalated","limit":self.limit,"maxCalls":self.max_calls})
    }
    fn record_finding(&mut self, req: &V) -> V {
        let claim = text(&req["claim"]).trim();
        if claim.is_empty() {
            return json!({"error":"claim"});
        }
        if self.findings.len() < 40 {
            self.findings.push(json!({
                "claim": claim.chars().take(400).collect::<String>(),
                "source": text(&req["source"]).trim().chars().take(300).collect::<String>(),
                "confidence": text(&req["confidence"]).trim()
            }));
        }
        json!({"action":"recorded","count":self.findings.len()})
    }

    fn respond(&mut self, req: &V) -> V {
        if !self.pending.is_empty() {
            return json!({"error":"order"});
        }
        let step_tokens = req["usage"]["total_tokens"]
            .as_u64()
            .or_else(|| req["tokens"].as_u64())
            .unwrap_or(0);
        self.used_tokens = self.used_tokens.saturating_add(step_tokens);
        if self.max_tokens > 0 && self.used_tokens >= self.max_tokens {
            return json!({
                "action":"budget",
                "usedTokens":self.used_tokens,
                "maxTokens":self.max_tokens,
                "usedCalls":self.used_calls,
                "messages":self.outbound_messages()
            });
        }
        let calls = req["calls"].as_array().cloned().unwrap_or_default();
        if calls.is_empty() {
            return json!({"action":"done","usedTokens":self.used_tokens,"usedCalls":self.used_calls});
        }
        if calls.len() > 32 || self.step >= self.limit {
            return json!({"action":"limit","messages":self.outbound_messages()});
        }
        self.used_calls = self.used_calls.saturating_add(calls.len() as u32);
        if self.max_calls > 0 && self.used_calls > self.max_calls {
            return json!({
                "action":"budget",
                "usedTokens":self.used_tokens,
                "maxTokens":self.max_tokens,
                "usedCalls":self.used_calls,
                "messages":self.outbound_messages()
            });
        }
        let mut ids = HashSet::new();
        let mut seen = HashSet::new();
        let mut parallel = true;
        let mut tasks = vec![];
        let mut schemas = vec![];
        for c in &calls {
            let name = text(&c["name"]);
            let id = text(&c["id"]);
            if id.is_empty() || !ids.insert(id) {
                return json!({"error":"callID"});
            }
            let signature = signature(c);
            let args = serde_json::from_str::<V>(text(&c["arguments"])).unwrap_or(V::Null);
            let blocked = if !self.allowed.contains(name) || !args.is_object() {
                "invalid"
            } else if !seen.insert(signature.clone())
                || self.failures.get(&signature).copied().unwrap_or(0) >= 2
            {
                "repeated"
            } else {
                ""
            };
            if blocked.is_empty() && is_mutating_tool(name) {
                self.mutated = true;
            }
            parallel &= matches!(
                name,
                "ask_dood"
                    | "web_search"
                    | "web_fetch"
                    | "web_discover"
                    | "web_deep"
                    | "image_search"
                    | "list_files"
                    | "search_files"
                    | "read_file"
                    | "read_extract"
                    | "system_info"
                    | "math_eval"
                    | "session_search"
                    | "list_windows"
                    | "calendar_list"
            );
            tasks.push(json!({"id":id,"name":name,"args":args,"blocked":blocked}));
            schemas.push(json!({"id":id,"type":"function","function":{"name":name,"arguments":c["arguments"]}}));
        }
        self.messages
            .push(json!({"role":"assistant","content":req["text"],"tool_calls":schemas}));
        self.pending = calls;
        json!({"action":"tools","tasks":tasks,"parallel":parallel})
    }
    fn observe(&mut self, req: &V) -> V {
        let Some(items) = req["items"].as_array() else {
            return json!({"error":"results"});
        };
        if items.len() != self.pending.len()
            || items.is_empty()
            || items
                .iter()
                .zip(&self.pending)
                .any(|(i, c)| i["id"] != c["id"])
        {
            return json!({"error":"order"});
        }
        for (c, i) in self.pending.drain(..).zip(items) {
            let mut out = i["output"].clone();
            let key = signature(&c);
            if out["ok"] == false {
                let failures = self.failures.entry(key).or_default();
                *failures += 1;
                if *failures >= 2 {
                    out["retry"] = json!("Change strategy or report the blocker.")
                }
            } else {
                self.failures.remove(&key);
            }
            let mut result = out.to_string();
            if result.len() > 48000 {
                let first = result.chars().take(26000).collect::<String>();
                let end = result.chars().rev().take(10000).collect::<Vec<_>>();
                result=json!({"partial":true,"start":first,"end":end.into_iter().rev().collect::<String>()}).to_string();
            }
            self.messages
                .push(json!({"role":"tool","tool_call_id":c["id"],"content":result}));
        }
        if let Some(steers) = req["steer"].as_array() {
            let notes: Vec<&str> = steers
                .iter()
                .filter_map(|s| s.as_str())
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !notes.is_empty() {
                self.messages.push(json!({
                    "role": "user",
                    "content": format!(
                        "[User message sent while you were working: take this into account immediately and adjust your next step or answer accordingly]\n{}",
                        notes.join("\n\n")
                    )
                }));
            }
        }
        self.next()
    }
}

struct Engine {
    db: Connection,
    turns: HashMap<String, Turn>,
}
impl Engine {
    fn open(db: Connection) -> rusqlite::Result<Self> {
        db.execute_batch("PRAGMA busy_timeout=2000;
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,run TEXT,step INTEGER,event TEXT,mutated INTEGER DEFAULT 0,at INTEGER DEFAULT(unixepoch()));
      CREATE INDEX IF NOT EXISTS run_seq ON events(run,seq);")?;
        let mut has_mutated = false;
        {
            let mut stmt = db.prepare("PRAGMA table_info(events)")?;
            let mut rows = stmt.query([])?;
            while let Some(row) = rows.next()? {
                let col: String = row.get(1)?;
                if col == "mutated" {
                    has_mutated = true;
                    break;
                }
            }
        }
        if !has_mutated {
            db.execute(
                "ALTER TABLE events ADD COLUMN mutated INTEGER DEFAULT 0",
                [],
            )?;
        }
        db.execute_batch("
      INSERT INTO events(run,step,event,mutated)
      SELECT e.run,e.step,'interrupted',COALESCE((SELECT MAX(mutated) FROM events x WHERE x.run=e.run),0)
      FROM events e
      WHERE e.seq IN (SELECT MAX(seq) FROM events GROUP BY run) AND e.event IN ('model','tools');
      DELETE FROM events WHERE at<unixepoch()-2592000;")?;
        Ok(Self {
            db,
            turns: HashMap::new(),
        })
    }
    fn interrupted_runs(&self) -> rusqlite::Result<V> {
        let mut stmt = self.db.prepare(
            "SELECT run, step, mutated, at FROM events WHERE seq IN (SELECT MAX(seq) FROM events GROUP BY run) AND event = 'interrupted' ORDER BY seq DESC LIMIT 20",
        )?;
        let rows = stmt
            .query_map([], |r| {
                let mutated: i64 = r.get(2)?;
                Ok(json!({
                    "run": r.get::<_, String>(0)?,
                    "step": r.get::<_, u32>(1)?,
                    "mutated": mutated != 0,
                    "safeToResume": mutated == 0,
                    "at": r.get::<_, i64>(3)?
                }))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(json!({"runs": rows}))
    }
    fn dispatch(&mut self, r: V) -> rusqlite::Result<V> {
        let op = text(&r["op"]);
        if op == "interrupted" {
            return self.interrupted_runs();
        }
        let id = text(&r["turn"]);
        if id.is_empty() || id.len() > 128 {
            return Ok(json!({"error":"turn"}));
        }
        if op == "begin" {
            if self.turns.contains_key(id) || self.turns.len() >= 64 {
                return Ok(json!({"error":"busy"}));
            }
            let allowed = r["allowed"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|s| text(s).to_owned())
                .collect();
            let limit = r["limit"].as_u64().unwrap_or(10).clamp(1, 32) as u32;
            self.turns.insert(
                id.to_owned(),
                Turn {
                    messages: r["messages"].as_array().cloned().unwrap_or_default(),
                    allowed,
                    limit,
                    budget: r["byteBudget"]
                        .as_u64()
                        .unwrap_or(if r["local"] == true { 63360 } else { 253440 })
                        .clamp(2048, 900000) as usize,
                    max_tokens: r["maxTokens"].as_u64().unwrap_or(0),
                    max_calls: r["maxCalls"]
                        .as_u64()
                        .unwrap_or((limit * 4) as u64)
                        .clamp(1, 128) as u32,
                    ..Default::default()
                },
            );
        }
        let Some(t) = self.turns.get_mut(id) else {
            return Ok(json!({"error":"unknown"}));
        };
        let res = match op {
            "begin" => t.next(),
            "shrink" => {
                if !t.pending.is_empty() {
                    return Ok(json!({"error":"pending"}));
                }
                t.budget = (t.budget * 3 / 5).max(2048);
                t.compact();
                return Ok(
                    json!({"action":"model","messages":t.outbound_messages(),"compacted":true,"limit":t.limit}),
                );
            }
            "respond" => t.respond(&r),
            "observe" => t.observe(&r),
            "escalate" => t.escalate(&r),
            "finding" => t.record_finding(&r),
            "cancel" => json!({"action":"cancelled"}),
            _ => json!({"error":"protocol"}),
        };
        let event = res["action"].as_str().unwrap_or("failed");
        if matches!(event, "escalated" | "recorded") {
            return Ok(res);
        }
        let step = t.step;
        let mutated = if t.mutated { 1 } else { 0 };
        let saved = self.db.execute(
            "INSERT INTO events(run,step,event,mutated) VALUES(?,?,?,?)",
            params![id, step, event, mutated],
        );
        if saved.is_err() || !matches!(event, "model" | "tools") {
            self.turns.remove(id);
        }
        saved?;
        Ok(res)
    }
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let path = std::env::args().nth(1).unwrap_or(":memory:".into());
    let mut e = Engine::open(Connection::open(path)?)?;
    let mut out = io::stdout().lock();
    for input in io::stdin().lock().lines() {
        let res = serde_json::from_str(&input?)
            .ok()
            .and_then(|r| e.dispatch(r).ok())
            .unwrap_or_else(|| json!({"error":"engine"}));
        writeln!(out, "{}", res)?;
        out.flush()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn setup() -> Engine {
        Engine::open(Connection::open_in_memory().unwrap()).unwrap()
    }
    fn start(e: &mut Engine) {
        assert_eq!(
            e.dispatch(json!({"turn":"a","op":"begin","allowed":["read_file"]}))
                .unwrap()["action"],
            "model"
        )
    }
    #[test]
    fn block_unknown_and_replay() {
        let mut e = setup();
        start(&mut e);
        let req = json!({"turn":"a","op":"respond","calls":[{"id":"1","name":"write_file","arguments":"{}"}]});
        assert_eq!(
            e.dispatch(req.clone()).unwrap()["tasks"][0]["blocked"],
            "invalid"
        );
        assert_eq!(e.dispatch(req).unwrap()["error"], "order");
        assert!(e.turns.is_empty());
    }
    #[test]
    fn interrupted() {
        let mut e = setup();
        start(&mut e);
        let resumed = Engine::open(e.db).unwrap();
        let status: String = resumed
            .db
            .query_row(
                "SELECT event FROM events ORDER BY seq DESC LIMIT 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(status, "interrupted")
    }
    #[test]
    fn shrink_preserves_request_and_completed_batch() {
        let mut t = Turn {
            budget: 5000,
            limit: 8,
            messages: vec![
                json!({"role":"system","content":"rules"}),
                json!({"role":"user","content":"context"}),
                json!({"role":"user","content":"original task"}),
            ],
            ..Default::default()
        };
        for id in 0..6 {
            t.messages
                .push(json!({"role":"assistant","tool_calls":[{"id":id}]}));
            t.messages
                .push(json!({"role":"tool","tool_call_id":id,"content":"résultat".repeat(3000)}));
        }
        assert!(t.compact());
        assert!(t.messages.iter().any(|x| x["content"] == "original task"));
        for (i, x) in t
            .messages
            .iter()
            .enumerate()
            .filter(|(_, x)| x["role"] == "tool")
        {
            assert_eq!(t.messages[i - 1]["tool_calls"][0]["id"], x["tool_call_id"]);
        }
        assert!(json!(t.messages).to_string().len() < 5100);
    }
    #[test]
    fn compact_keeps_tool_pair() {
        let mut turn = Turn {
            budget: 40,
            messages: (0..12)
                .map(|_| json!({"role":"user","content":"data"}))
                .collect(),
            ..Default::default()
        };
        turn.messages[5] = json!({"role":"assistant","tool_calls":[]});
        turn.messages[6] = json!({"role":"tool"});
        assert!(turn.compact());
        assert_eq!(turn.messages[3]["role"], "assistant");
        assert_eq!(turn.messages[4]["role"], "tool")
    }
    #[test]
    fn budget_and_safe_resume_tracking() {
        let mut e = setup();
        assert_eq!(
            e.dispatch(json!({"turn":"b1","op":"begin","allowed":["edit_file"],"maxTokens":500}))
                .unwrap()["action"],
            "model"
        );
        let over = e
            .dispatch(json!({"turn":"b1","op":"respond","usage":{"total_tokens":520},"calls":[]}))
            .unwrap();
        assert_eq!(over["action"], "budget");

        // Interrupted before mutation => safeToResume: true; after mutation => safeToResume: false
        assert_eq!(
            e.dispatch(json!({"turn":"clean","op":"begin","allowed":["read_file"]}))
                .unwrap()["action"],
            "model"
        );
        assert_eq!(
            e.dispatch(json!({"turn":"dirty","op":"begin","allowed":["edit_file"]}))
                .unwrap()["action"],
            "model"
        );
        assert_eq!(
            e.dispatch(json!({"turn":"dirty","op":"respond","calls":[{"id":"1","name":"edit_file","arguments":"{\"path\":\"a.txt\"}"}]}))
                .unwrap()["action"],
            "tools"
        );
        let mut resumed = Engine::open(e.db).unwrap();
        let list = resumed.dispatch(json!({"op":"interrupted"})).unwrap();
        let runs = list["runs"].as_array().unwrap();
        let clean = runs.iter().find(|r| r["run"] == "clean").unwrap();
        let dirty = runs.iter().find(|r| r["run"] == "dirty").unwrap();
        assert_eq!(clean["safeToResume"], true);
        assert_eq!(dirty["safeToResume"], false);
    }
    #[test]
    fn escalate_and_findings_survive_compaction() {
        let mut e = setup();
        assert_eq!(
            e.dispatch(json!({"turn":"r1","op":"begin","limit":4,"allowed":["web_search"]}))
                .unwrap()["action"],
            "model"
        );
        let esc = e
            .dispatch(json!({"turn":"r1","op":"escalate","limit":28}))
            .unwrap();
        assert_eq!(esc["limit"], 28);
        let rec = e
            .dispatch(json!({"turn":"r1","op":"finding","claim":"Tank build 2002.03","source":"https://ds.lordtry.com/file/"}))
            .unwrap();
        assert_eq!(rec["count"], 1);
        let tools = e
            .dispatch(json!({"turn":"r1","op":"respond","calls":[{"id":"c1","name":"web_search","arguments":"{\"query\":\"ds\"}"}]}))
            .unwrap();
        assert_eq!(tools["action"], "tools");
        let next = e
            .dispatch(
                json!({"turn":"r1","op":"observe","items":[{"id":"c1","output":{"ok":true}}]}),
            )
            .unwrap();
        assert_eq!(next["limit"], 28);
        assert_eq!(next["findings"], 1);
        let last_msg = next["messages"].as_array().unwrap().last().unwrap();
        assert!(last_msg["content"]
            .as_str()
            .unwrap()
            .contains("Tank build 2002.03"));
    }
    #[test]
    fn limit_returns_messages_with_findings_for_wrapup() {
        let mut e = setup();
        assert_eq!(
            e.dispatch(json!({"turn":"lim1","op":"begin","limit":1,"allowed":["web_search"],"messages":[{"role":"user","content":"find files"}]}))
                .unwrap()["action"],
            "model"
        );
        e.dispatch(json!({"turn":"lim1","op":"finding","claim":"Verified ZIP","source":"https://example.org/a.zip"}))
            .unwrap();
        let limited = e
            .dispatch(json!({"turn":"lim1","op":"respond","calls":[{"id":"c1","name":"web_search","arguments":"{\"query\":\"more\"}"}]}))
            .unwrap();
        assert_eq!(limited["action"], "limit");
        let msgs = limited["messages"].as_array().unwrap();
        assert!(msgs
            .iter()
            .any(|m| m["content"].as_str().unwrap_or("").contains("Verified ZIP")));
        assert!(msgs.iter().all(|m| m.get("tool_calls").is_none()));
    }
    #[test]
    fn observe_injects_steering_message() {
        let mut e = setup();
        assert_eq!(
            e.dispatch(json!({"turn":"st1","op":"begin","limit":6,"allowed":["web_search"],"messages":[{"role":"user","content":"Find concerts"}]}))
                .unwrap()["action"],
            "model"
        );
        let tools = e
            .dispatch(json!({"turn":"st1","op":"respond","calls":[{"id":"c1","name":"web_search","arguments":"{\"query\":\"concerts\"}"}]}))
            .unwrap();
        assert_eq!(tools["action"], "tools");
        let next = e
            .dispatch(json!({
                "turn":"st1",
                "op":"observe",
                "items":[{"id":"c1","output":{"ok":true,"results":["Paris"]}}],
                "steer":["Only in France please"]
            }))
            .unwrap();
        assert_eq!(next["action"], "model");
        let msgs = next["messages"].as_array().unwrap();
        let last = msgs.last().unwrap();
        assert_eq!(last["role"], "user");
        assert!(last["content"].as_str().unwrap().contains("Only in France please"));
    }
}
