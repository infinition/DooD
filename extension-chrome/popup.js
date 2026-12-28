'use strict';

const msg = (k, fallback = '') => chrome.i18n.getMessage(k) || fallback;
const $ = (id) => document.getElementById(id);

let currentTab = null;

function applyLabels() {
  $('title').textContent = msg('ext_name', 'Dood Browser');
  $('lblEnable').textContent = msg('toggle_enable', 'Allow Doods to drive Chrome');
  $('lblCursor').textContent = msg('toggle_cursor', 'Animated Dood cursor');
  $('lblPort').textContent = msg('label_port', 'Local port');
  $('lblDriving').textContent = msg('driving_label', 'Active tab:');
  $('stopBtn').textContent = msg('btn_stop', 'Stop control');
  $('savePageBtn').textContent = msg('btn_save_page', 'Save page to Dood memory');
  $('noteInput').placeholder = msg('note_placeholder', 'Optional note...');
  $('lblPrivacy').textContent = msg('privacy_title', 'Local bridge & privacy');
  $('privacyNote').textContent = msg('privacy_note', 'Connects strictly to 127.0.0.1.');
}

async function refresh() {
  const state = await chrome.runtime.sendMessage({ type: 'get-state' });
  if (!state) return;

  $('enabled').checked = !!state.enabled;
  $('doodCursor').checked = !!state.doodCursor;
  if (document.activeElement !== $('port')) {
    $('port').value = String(state.port || 18419);
  }

  const dot = $('dot');
  dot.classList.toggle('driving', !!state.driving);
  dot.classList.toggle('on', !!state.connected && !state.driving);

  if (!state.enabled) {
    $('status').textContent = msg('status_off', 'Paused');
  } else if (state.driving) {
    $('status').textContent = msg('status_driving', 'Driving tab');
  } else if (state.connected) {
    $('status').textContent = msg('status_connected', 'Connected to Dood');
  } else {
    $('status').textContent = msg('status_waiting', 'Waiting for Dood app...');
  }

  const tag = $('doodTag');
  if (state.driving && state.activeDoodName) {
    tag.hidden = false;
    tag.textContent = state.activeDoodName;
  } else {
    tag.hidden = true;
  }

  const drivingCard = $('drivingCard');
  drivingCard.hidden = !state.driving;
  if (state.driving) {
    $('drivingUrl').textContent = state.drivenUrl || '';
  }

  $('savePageBtn').disabled = !state.connected || !currentTab?.url;
}

async function loadActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab || null;
  $('pageTitle').textContent = tab?.title || '';
  $('pageUrl').textContent = tab?.url || '';
}

$('enabled').addEventListener('change', async (e) => {
  await chrome.runtime.sendMessage({ type: 'set-enabled', enabled: e.target.checked });
  refresh();
});

$('doodCursor').addEventListener('change', async (e) => {
  await chrome.runtime.sendMessage({ type: 'set-cursor', doodCursor: e.target.checked });
  refresh();
});

$('port').addEventListener('change', async (e) => {
  const val = Number(e.target.value);
  if (Number.isInteger(val) && val >= 1024 && val <= 65535) {
    await chrome.runtime.sendMessage({ type: 'set-port', port: val });
    refresh();
  }
});

$('stopBtn').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'stop-control' });
  refresh();
});

$('savePageBtn').addEventListener('click', async () => {
  if (!currentTab?.url) return;
  const fb = $('saveFeedback');
  fb.classList.remove('err');
  fb.textContent = '';
  const res = await chrome.runtime.sendMessage({
    type: 'save-page',
    entry: {
      title: currentTab.title || '',
      url: currentTab.url,
      note: $('noteInput').value.trim(),
    },
  });
  if (res?.ok) {
    $('noteInput').value = '';
    fb.textContent = msg('saved_ok', 'Saved.');
  } else {
    fb.classList.add('err');
    fb.textContent = msg('saved_offline', 'Connect to Dood first.');
  }
});

chrome.runtime.onMessage.addListener((m) => {
  if (m?.type === 'state-changed') refresh();
});

applyLabels();
loadActiveTab().then(refresh);
