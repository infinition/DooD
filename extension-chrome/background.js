/**
 * Dood Chrome Extension service worker.
 *
 * Connects locally to ws://127.0.0.1:<port>/ws/browser exposed by Dood.app.
 * Uses chrome.debugger so injected visual overlays and page reads bypass strict
 * site CSP while keeping Chrome's honest debugging banner visible.
 */

const DEFAULTS = {
  port: 18419,
  enabled: true,
  doodCursor: true,
};

const CDP_PROTOCOL = '1.3';
const PING_MS = 18000;
const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 20000;
const CONTROL_IDLE_MS = 35000;
const IDLE_ALARM = 'dood-control-idle';

const ALLOWED_CDP_METHODS = new Set([
  'Input.dispatchMouseEvent',
  'Input.dispatchKeyEvent',
  'Runtime.evaluate',
  'DOM.setFileInputFiles',
  'Emulation.setDeviceMetricsOverride',
  'Emulation.clearDeviceMetricsOverride',
  'Emulation.setTouchEmulationEnabled',
  'Network.getCookies',
  'Page.handleJavaScriptDialog',
]);

let socket = null;
let drivenTabId = null;
let groupId = null;
let attachedTabId = null;
let adoptedTab = null; // { id, originalGroup }
let glowScript = null;
let glowScriptId = null;
let lastGlowSource = null;
let tapScript = null;
let tapRegistered = false;
let reconnectMs = RECONNECT_MIN_MS;
let reconnectTimer = null;
let pingTimer = null;
let idleTimer = null;
let isConnected = false;
let activeDoodName = '';
let nextReqId = 1;
const pendingReplies = new Map();
let dialogPolicy = null; // { accept: bool, promptText: string } used once then cleared
let lastDialog = null;

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

async function setSettings(patch) {
  await chrome.storage.local.set(patch);
  broadcastState();
}

function broadcastState() {
  chrome.runtime.sendMessage({ type: 'state-changed' }).catch(() => {});
}

async function tabUrl(id) {
  if (id === null) return null;
  try {
    const t = await chrome.tabs.get(id);
    return t.url || t.pendingUrl || null;
  } catch {
    return null;
  }
}

async function currentState() {
  const s = await getSettings();
  return {
    ...s,
    connected: socket !== null && socket.readyState === WebSocket.OPEN,
    driving: attachedTabId !== null,
    drivenTabId,
    drivenUrl: await tabUrl(attachedTabId),
    activeDoodName,
  };
}

function updateBadge() {
  if (attachedTabId !== null) {
    chrome.action.setBadgeText({ text: '▶' });
    chrome.action.setBadgeBackgroundColor({ color: '#45d483' });
    return;
  }
  if (isConnected) {
    chrome.action.setBadgeText({ text: '●' });
    chrome.action.setBadgeBackgroundColor({ color: '#a1f944' });
    return;
  }
  chrome.action.setBadgeText({ text: '' });
}

/* ---------------------------------------------------------- WebSocket */

async function connect() {
  clearTimeout(reconnectTimer);
  const { port, enabled } = await getSettings();
  if (!enabled) return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const wsUrl = `ws://127.0.0.1:${port}/ws/browser`;
  try {
    socket = new WebSocket(wsUrl);
  } catch {
    scheduleReconnect();
    return;
  }

  socket.onopen = async () => {
    isConnected = true;
    reconnectMs = RECONNECT_MIN_MS;
    updateBadge();
    broadcastState();
    const s = await getSettings();
    sendJSON({
      type: 'hello',
      extensionId: chrome.runtime.id,
      version: chrome.runtime.getManifest().version,
      doodCursor: !!s.doodCursor,
    });
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        sendJSON({ type: 'ping' });
      }
    }, PING_MS);
  };

  socket.onmessage = async (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (typeof msg.req === 'number') {
      const wait = pendingReplies.get(msg.req);
      if (wait) {
        pendingReplies.delete(msg.req);
        clearTimeout(wait.timer);
        if (msg.ok) wait.resolve(msg);
        else wait.reject(new Error(msg.error || 'Dood refused request'));
      }
      return;
    }
    if (typeof msg.id !== 'number') return;
    try {
      const result = await executeCommand(msg.action, msg.params || {});
      sendJSON({ id: msg.id, ok: true, result });
    } catch (err) {
      sendJSON({ id: msg.id, ok: false, error: String((err && err.message) || err) });
    }
  };

  socket.onclose = () => {
    socket = null;
    isConnected = false;
    clearInterval(pingTimer);
    updateBadge();
    broadcastState();
    scheduleReconnect();
  };

  socket.onerror = () => {
    // onclose always fires next
  };
}

function sendJSON(obj) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(obj));
  }
}

async function scheduleReconnect() {
  const { enabled } = await getSettings();
  if (!enabled) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, reconnectMs);
  reconnectMs = Math.min(Math.round(reconnectMs * 1.7), RECONNECT_MAX_MS);
}

function disconnect() {
  clearInterval(pingTimer);
  clearTimeout(reconnectTimer);
  clearIdleTimers();
  if (socket) {
    const s = socket;
    socket = null;
    try { s.close(); } catch {}
  }
  isConnected = false;
  releaseControl().catch(() => {});
  updateBadge();
  broadcastState();
}

/* ---------------------------------------------------------- Tab & CDP */

async function ensureDrivenTab() {
  if (drivenTabId !== null) {
    try {
      await chrome.tabs.get(drivenTabId);
      return drivenTabId;
    } catch {
      drivenTabId = null;
      groupId = null;
    }
  }
  const tab = await chrome.tabs.create({ url: 'about:blank', active: true });
  drivenTabId = tab.id;
  try {
    groupId = await chrome.tabs.group({ tabIds: [drivenTabId] });
    await chrome.tabGroups.update(groupId, {
      title: chrome.i18n.getMessage('group_title') || 'Dood',
      color: 'green',
      collapsed: false,
    });
  } catch {
    // Tab groups unavailable in some window types
  }
  return drivenTabId;
}

async function attach() {
  const id = await ensureDrivenTab();
  if (attachedTabId === id) return id;
  if (attachedTabId !== null) await detach();
  await chrome.debugger.attach({ tabId: id }, CDP_PROTOCOL);
  attachedTabId = id;
  tapRegistered = false;
  glowScriptId = null;
  lastGlowSource = null;
  await cdp('Page.enable', {});
  await cdp('Runtime.enable', {});
  updateBadge();
  broadcastState();
  return id;
}

async function detach() {
  if (attachedTabId === null) return;
  const id = attachedTabId;
  attachedTabId = null;
  glowScriptId = null;
  lastGlowSource = null;
  tapRegistered = false;
  activeDoodName = '';
  updateBadge();
  broadcastState();
  try {
    await chrome.debugger.detach({ tabId: id });
  } catch {}
}

async function restoreAdoptedTab() {
  if (!adoptedTab) return;
  const { id, originalGroup } = adoptedTab;
  adoptedTab = null;
  try {
    if (originalGroup !== undefined && originalGroup >= 0) {
      await chrome.tabs.group({ tabIds: [id], groupId: originalGroup });
    } else {
      await chrome.tabs.ungroup([id]);
    }
  } catch {}
}

function clearIdleTimers() {
  clearTimeout(idleTimer);
  idleTimer = null;
  try { chrome.alarms?.clear(IDLE_ALARM); } catch {}
}

function armIdleTimer() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    releaseControl().catch(() => {});
  }, CONTROL_IDLE_MS);
  try {
    chrome.alarms?.create(IDLE_ALARM, { delayInMinutes: 0.7 });
  } catch {}
}

async function releaseControl() {
  clearIdleTimers();
  if (attachedTabId !== null) {
    await evaluateInPage('window.__doodGlowOff && window.__doodGlowOff()').catch(() => {});
  }
  await restoreAdoptedTab();
  await detach();
  glowScript = null;
}

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (alarm.name === IDLE_ALARM) {
    releaseControl().catch(() => {});
  }
});

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (source.tabId !== attachedTabId) return;
  if (method === 'Page.javascriptDialogOpening') {
    const policy = dialogPolicy;
    dialogPolicy = null;
    const accept = policy ? !!policy.accept : false;
    const promptText = policy && typeof policy.promptText === 'string' ? policy.promptText : '';
    lastDialog = {
      type: (params && params.type) || 'alert',
      message: (params && params.message) || '',
      accepted: accept,
      at: Date.now(),
    };
    const args = { accept };
    if (accept && promptText) args.promptText = promptText;
    chrome.debugger.sendCommand(
      { tabId: source.tabId },
      'Page.handleJavaScriptDialog',
      args,
      () => void chrome.runtime.lastError,
    );
  }
});

chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId === attachedTabId) {
    attachedTabId = null;
    activeDoodName = '';
    updateBadge();
    broadcastState();
  }
  if (adoptedTab && source.tabId === adoptedTab.id) {
    restoreAdoptedTab().catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((id) => {
  if (adoptedTab && id === adoptedTab.id) adoptedTab = null;
  if (id === drivenTabId) {
    drivenTabId = null;
    groupId = null;
    if (attachedTabId === id) {
      attachedTabId = null;
      activeDoodName = '';
      updateBadge();
      broadcastState();
    }
  }
});

function cdp(method, params) {
  return new Promise((resolve, reject) => {
    if (attachedTabId === null) {
      reject(new Error('Debugger not attached'));
      return;
    }
    chrome.debugger.sendCommand({ tabId: attachedTabId }, method, params, (res) => {
      const err = chrome.runtime.lastError;
      if (err) reject(new Error(err.message));
      else resolve(res || {});
    });
  });
}

async function evaluateInPage(expression) {
  const res = await cdp('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (res.exceptionDetails) {
    const d = res.exceptionDetails;
    throw new Error((d.exception && d.exception.description) || d.text || 'Script error');
  }
  return res.result ? res.result.value : null;
}

async function waitForLoad(maxMs = 15000) {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    try {
      const ready = await evaluateInPage('document.readyState');
      if (ready === 'complete' || ready === 'interactive') {
        if (ready === 'complete') return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 180));
  }
}

/* ---------------------------------------------------------- Commands */

async function executeCommand(action, params) {
  if (action !== 'ping') armIdleTimer();
  if (typeof params.doodName === 'string' && params.doodName) {
    activeDoodName = params.doodName;
    broadcastState();
  }

  switch (action) {
    case 'ping':
      return { pong: true };

    case 'navigate': {
      await attach();
      const tid = await ensureDrivenTab();
      await chrome.tabs.update(tid, { active: true });
      try {
        const t = await chrome.tabs.get(tid);
        await chrome.windows.update(t.windowId, { focused: true });
      } catch {}
      await cdp('Page.navigate', { url: params.url });
      await waitForLoad();
      if (glowScript) await evaluateInPage(glowScript).catch(() => {});
      return { url: await tabUrl(tid) || params.url };
    }

    case 'eval': {
      await attach();
      const curUrl = await tabUrl(attachedTabId) || '';
      if (/^(chrome|chrome-extension|edge|devtools):\/\//i.test(curUrl)) {
        throw new Error(`Chrome blocks script access on internal page (${curUrl}). Use computer(action="read" or "screenshot") instead.`);
      }
      const value = await evaluateInPage(params.script);
      return { value };
    }

    case 'screenshot': {
      await attach();
      const res = await cdp('Page.captureScreenshot', { format: 'png' });
      return { data: res.data };
    }

    case 'glow': {
      const s = await getSettings();
      if (params.on) {
        glowScript = params.script || glowScript;
        await attach();
        if (glowScript) {
          const fullSource = `window.__doodUseMascotCursor = ${s.doodCursor ? 'true' : 'false'};\n` + glowScript;
          if (fullSource !== lastGlowSource) {
            if (glowScriptId) {
              await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: glowScriptId }).catch(() => {});
              glowScriptId = null;
            }
            try {
              const added = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: fullSource });
              glowScriptId = added && added.identifier ? added.identifier : null;
              lastGlowSource = fullSource;
            } catch {}
          }
          await evaluateInPage(fullSource).catch(() => {});
        }
      } else {
        if (attachedTabId !== null) {
          if (glowScriptId) {
            await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: glowScriptId }).catch(() => {});
            glowScriptId = null;
          }
          await evaluateInPage('window.__doodGlowOff && window.__doodGlowOff()').catch(() => {});
        }
        glowScript = null;
        lastGlowSource = null;
      }
      return { on: !!params.on, doodCursor: !!s.doodCursor };
    }

    case 'tap': {
      await attach();
      tapScript = params.script || tapScript;
      if (tapScript && !tapRegistered) {
        try {
          await cdp('Page.addScriptToEvaluateOnNewDocument', { source: tapScript });
          tapRegistered = true;
        } catch {}
      }
      if (tapScript) await evaluateInPage(tapScript).catch(() => {});
      return { tap: true };
    }

    case 'cdp': {
      if (!ALLOWED_CDP_METHODS.has(params.method)) {
        throw new Error(`CDP method not allowed: ${params.method || '(missing)'}`);
      }
      await attach();
      if (params.method === 'Input.dispatchKeyEvent' || params.method === 'Input.dispatchMouseEvent') {
        try {
          const t = await chrome.tabs.get(attachedTabId);
          if (!t.active) await chrome.tabs.update(attachedTabId, { active: true });
          await chrome.windows.update(t.windowId, { focused: true });
        } catch {}
      }
      const result = await cdp(params.method, params.params || {});
      if (params.method === 'Network.getCookies' && Array.isArray(result.cookies)) {
        return {
          cookies: result.cookies.map((c) => ({
            name: c.name || '',
            domain: c.domain || '',
            path: c.path || '',
            secure: !!c.secure,
            httpOnly: !!c.httpOnly,
            sameSite: c.sameSite || '',
            valueLength: String(c.value || '').length,
          })),
        };
      }
      return result;
    }

    case 'tabs': {
      const tabs = await chrome.tabs.query({});
      let focusedWin = -1;
      try {
        const w = await chrome.windows.getLastFocused();
        focusedWin = w.id;
      } catch {}
      return {
        tabs: tabs.map((t) => ({
          tabId: t.id,
          title: t.title || '',
          url: t.url || t.pendingUrl || '',
          active: !!t.active,
          windowId: t.windowId,
          windowFocused: t.windowId === focusedWin,
          ours: t.id === drivenTabId,
        })),
        driving: drivenTabId,
      };
    }

    case 'open_tab': {
      const targetUrl = typeof params.url === 'string' && params.url ? params.url : 'about:blank';
      await restoreAdoptedTab();
      await detach();
      const tab = await chrome.tabs.create({ url: targetUrl, active: true });
      drivenTabId = tab.id;
      try {
        if (groupId !== null) {
          await chrome.tabs.group({ tabIds: [drivenTabId], groupId });
        } else {
          groupId = await chrome.tabs.group({ tabIds: [drivenTabId] });
          await chrome.tabGroups.update(groupId, {
            title: chrome.i18n.getMessage('group_title') || 'Dood',
            color: 'green',
            collapsed: false,
          });
        }
      } catch {}
      await attach();
      if (targetUrl !== 'about:blank') await waitForLoad();
      if (glowScript) await evaluateInPage(glowScript).catch(() => {});
      let finalTitle = '';
      try {
        const info = await chrome.tabs.get(drivenTabId);
        finalTitle = info.title || '';
      } catch {}
      return { tabId: drivenTabId, url: await tabUrl(drivenTabId) || targetUrl, title: finalTitle };
    }

    case 'select': {
      const target = Number(params.tabId);
      if (!Number.isInteger(target)) throw new Error('select needs a numeric tabId');
      let tab;
      try {
        tab = await chrome.tabs.get(target);
      } catch {
        throw new Error(`No tab ${target} (list open tabs with action="tabs")`);
      }
      await restoreAdoptedTab();
      await detach();
      drivenTabId = target;
      adoptedTab = { id: target, originalGroup: tab.groupId };
      try {
        const g = await chrome.tabs.group({ tabIds: [target] });
        await chrome.tabGroups.update(g, {
          title: chrome.i18n.getMessage('group_title') || 'Dood',
          color: 'green',
          collapsed: false,
        });
        groupId = g;
      } catch {}
      await attach();
      if (glowScript) await evaluateInPage(glowScript).catch(() => {});
      await chrome.tabs.update(target, { active: true });
      try {
        await chrome.windows.update(tab.windowId, { focused: true });
      } catch {}
      return { tabId: target, url: tab.url || '', title: tab.title || '' };
    }

    case 'dialog': {
      dialogPolicy = {
        accept: !!params.accept,
        promptText: typeof params.text === 'string' ? params.text : '',
      };
      return { armed: true, accept: dialogPolicy.accept };
    }

    case 'drain_dialog': {
      const d = lastDialog;
      lastDialog = null;
      return { dialog: d };
    }

    case 'close': {
      const borrowedId = adoptedTab && adoptedTab.id;
      await releaseControl();
      if (params.closeTab && drivenTabId !== null && drivenTabId !== borrowedId) {
        try { await chrome.tabs.remove(drivenTabId); } catch {}
        drivenTabId = null;
        groupId = null;
      }
      return { closed: true };
    }

    default:
      throw new Error(`Unknown browser bridge action: ${action}`);
  }
}

/* ---------------------------------------------------------- Popup RPC */

async function savePageToDoodMemory(entry) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    throw new Error('offline');
  }
  const req = nextReqId++;
  sendJSON({ type: 'save_memory', req, entry });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingReplies.delete(req);
      reject(new Error('timeout'));
    }, 8000);
    pendingReplies.set(req, { resolve, reject, timer });
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'get-state') {
    currentState().then(sendResponse);
    return true;
  }
  if (msg.type === 'set-enabled') {
    setSettings({ enabled: !!msg.enabled }).then(() => {
      if (msg.enabled) {
        reconnectMs = RECONNECT_MIN_MS;
        connect();
      } else {
        disconnect();
      }
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg.type === 'set-cursor') {
    setSettings({ doodCursor: !!msg.doodCursor }).then(async () => {
      if (attachedTabId !== null) {
        await evaluateInPage(
          `window.__doodSetCursorMode && window.__doodSetCursorMode(${msg.doodCursor ? 'true' : 'false'})`
        ).catch(() => {});
      }
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg.type === 'set-port') {
    const port = Math.max(1024, Math.min(65535, Number(msg.port) || DEFAULTS.port));
    setSettings({ port }).then(() => {
      disconnect();
      connect();
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg.type === 'stop-control') {
    releaseControl().then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }
  if (msg.type === 'save-page') {
    savePageToDoodMemory(msg.entry)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String((err && err.message) || err) }));
    return true;
  }
  return false;
});

chrome.runtime.onInstalled.addListener(() => {
  connect();
});

chrome.runtime.onStartup.addListener(() => {
  connect();
});

connect();
