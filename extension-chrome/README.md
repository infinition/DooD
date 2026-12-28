# Dood Browser Extension (Chrome)

Lets your Doods visually browse, click, fill forms and inspect tabs inside your real Chrome session with an animated Dood cursor, neon frame, green Dood tab group and live steering HUD.

## Install in Chrome (4 steps)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension-chrome` folder.
4. Pin **Dood Browser** in the toolbar. Its dot turns green as soon as Dood.app is running on port `18419`.

## Security

- Binds strictly to `127.0.0.1`.
- Accepts only the Dood extension ID (`afccihcbmdkcfgijcghofmmllmglnhgi`).
- Cookie values never leave Chrome (only metadata is returned).
- Click **Stop control** in the popup or in the on-page HUD to disconnect immediately.
