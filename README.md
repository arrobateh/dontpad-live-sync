# Dontpad Live Sync

**Version 0.1.0 — MVP** · Share the active VS Code document to a Dontpad page during a class, with conservative synchronization and privacy safeguards.

> This is an experimental, unofficial integration. It is not affiliated with or endorsed by Dontpad, and the service does not provide a documented public API for this integration.

## Install locally

Download or build the VSIX, then install it in VS Code:

```sh
code --install-extension dist/dontpad-live-sync-0.1.0.vsix
```

Restart or reload VS Code if prompted.

## Quick start

1. Open the document you intend to share, then run **Dontpad: Set target page** from the Command Palette. Select the base URL `https://dontpad.com/` (or the offered `www` alternative), then enter a page suffix such as `aularesidencia`. The resulting page URL is `https://dontpad.com/aularesidencia`.
2. Run **Dontpad: Start Broadcasting** (Start Sync) from the Command Palette and review/accept the first-publication warning. The extension bootstraps the remote page before syncing and asks for confirmation if starting would overwrite existing remote content.

The status bar shows the current sync state; select it for status actions. Use **Dontpad: Pause** and **Dontpad: Resume** to pause and resume. If the remote page changes while you are syncing, the extension preserves the conflict and offers a one-click **Overwrite** action; choose it only when you intend to replace the remote content. You can also use **Dontpad: Stop Broadcasting** to stop.

## Important privacy and service limits

- Dontpad pages are public to anyone who knows the URL and can be edited by them. The service does not provide a page history for recovery. Treat the URL as non-secret, not as access control.
- Do not share secrets, credentials, personal information, student records, or other confidential data. Secret detection is an additional safeguard, not a guarantee that sensitive content will be caught.
- School networks often use shared IP addresses or NAT. Other users on the same public IP may contribute to service-side limits; changing a page can also trigger a 10-minute cooldown in the extension. A `429` response may prevent syncing until the service allows requests again.
- The extension does not bypass CAPTCHA, HTTP `429`, rate limits, or other service restrictions. Stop and wait rather than retrying through another route.
- This project is experimental, unofficial, and may stop working if the service changes.

## License

[MIT](LICENSE). The license does not imply Dontpad endorsement or authorization.

## Current Provider Defaults (LivePad & Dontpad)

- **Default provider (`livepad`):** points to `https://pad.xuxaserver.live/` (or any compatible self-hosted HTTPS LivePad server). Uses automatic **claim-on-first-write** per-page tokens stored in VS Code `SecretStorage`, **10-day TTL** (`240h`), read-only student view with real-time SSE, syntax highlighting, local pause/resume of live updates, and strict CSP with nonce.
- **Optional provider (`dontpad`):** `https://dontpad.com/` remains available as an optional preset in `Dontpad: Configure Page`, keeping single-page conservative limits (10 s default interval, 5.5 s floor, 10-minute target-change cooldown, no CAPTCHA bypass).
- **Accessibility:** targets WCAG 2.2 Level A/AA practices (high-contrast states/line numbers, native font-size `<select>`, semantic `<pre><code>`, polite status announcements, `forced-colors` support, and interactive `button` role on the VS Code status bar item). Screen reader validation in real VS Code/NVDA/VoiceOver remains part of the manual test plan in `docs/TEST_PLAN.md`.
