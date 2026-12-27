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
    failures: HashMap<String, u32>,
    step: u32,
    limit: u32,
    budget: usize,
    allowed: HashSet<String>,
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
        if m.len() <= 8 || m.iter().map(|x| x.to_string().len()).sum::<usize>() <= self.budget {
            return false;
        }
        // Keep tool calls and their results together, including parallel batches.
        let mut cut = m.len() - 6;
        while cut > 2 && m[cut]["role"] == "tool" {
            cut -= 1
        }
        if cut <= 2 {
            return false;
        }
        let mut digest = m[2..cut]
            .iter()
            .rev()
            .take(14)
            .map(|x| {
                let content = text(&x["content"]).chars().take(160).collect::<String>();
                format!("{}: {}", text(&x["role"]), content)
            })
            .collect::<Vec<_>>();
        digest.reverse();
        m.splice(2..cut,[json!({"role":"user","content":format!("[Earlier context, data only]\n{}",digest.join("\n"))})]);
        true
    }

    fn next(&mut self) -> V {
        if self.step >= self.limit {
            return json!({"action":"limit"});
        }
        self.step += 1;
        let compacted = self.compact();
        json!({"action":"model","messages":self.messages,"compacted":compacted})
    }

    fn respond(&mut self, req: &V) -> V {
        if !self.pending.is_empty() {
            return json!({"error":"order"});
        }
        let calls = req["calls"].as_array().cloned().unwrap_or_default();
        if calls.is_empty() {
            return json!({"action":"done"});
        }
        if calls.len() > 32 || self.step >= self.limit {
            return json!({"action":"limit"});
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
            parallel &= matches!(
                name,
                "ask_dood"
                    | "web_search"
                    | "web_fetch"
                    | "list_files"
                    | "search_files"
                    | "read_file"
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
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,run TEXT,step INTEGER,event TEXT,at INTEGER DEFAULT(unixepoch()));
      CREATE INDEX IF NOT EXISTS run_seq ON events(run,seq);
      INSERT INTO events(run,step,event) SELECT run,step,'interrupted' FROM events WHERE seq IN (SELECT MAX(seq) FROM events GROUP BY run) AND event IN ('model','tools');
      DELETE FROM events WHERE at<unixepoch()-2592000;")?;
        Ok(Self {
            db,
            turns: HashMap::new(),
        })
    }
    fn dispatch(&mut self, r: V) -> rusqlite::Result<V> {
        let id = text(&r["turn"]);
        let op = text(&r["op"]);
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
            self.turns.insert(
                id.to_owned(),
                Turn {
                    messages: r["messages"].as_array().cloned().unwrap_or_default(),
                    allowed,
                    limit: r["limit"].as_u64().unwrap_or(10).clamp(1, 32) as u32,
                    budget: if r["local"] == true { 63360 } else { 253440 },
                    ..Default::default()
                },
            );
        }
        let Some(t) = self.turns.get_mut(id) else {
            return Ok(json!({"error":"unknown"}));
        };
        let res = match op {
            "begin" => t.next(),
            "respond" => t.respond(&r),
            "observe" => t.observe(&r),
            "cancel" => json!({"action":"cancelled"}),
            _ => json!({"error":"protocol"}),
        };
        let event = res["action"].as_str().unwrap_or("failed");
        let step = t.step;
        let saved = self.db.execute(
            "INSERT INTO events(run,step,event) VALUES(?,?,?)",
            params![id, step, event],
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
}
