# Reverie 0.1 • private Android roleplay prototype

## Phone preview on GitHub Pages

The self-contained docs/index.html runs scripted demo mode without server requests. Use the main branch and /docs as the publishing source if you choose to enable Pages. Keep the project private. Check site visibility before publishing. Do not enter secrets or private exports in the demo. Rebuild after changing public files with `node build.mjs`. The server is separate and cannot run on Pages.

## Run

Install Node.js 24 on the host. Extract the entire folder before starting. Double-click Start.cmd on Windows or run `node --env-file-if-exists=.env server.js` in this folder. There are no npm dependencies. Local address is http://127.0.0.1:8787. Keep the process running. The bundled Hanna conversation is fictional sample data. The sample uses initials. No personal screenshots are bundled.

For your phone, sign into your private Tailscale network on both devices. Restrict access to your own devices. Run `tailscale serve --bg http://127.0.0.1:8787` on the host. Copy .env.example to .env and set REVERIE_HOST to the exact hostname from Serve, without https:// or a trailing slash. Restart Reverie. Open the private HTTPS address in Android Chrome and use Add to Home screen. The manifest is included. There is no offline server mode. Never publish the port or use Funnel. There is no app login. Anyone who can access the service can read, change and export the workspace and incur provider charges.

## Try it

Send “Hanna moved to Boulder.” without the quotes in Demo. Tap Hanna's name to see Residence, open History to jump to evidence, or restore the old value. Set Occupation to Review, save at the bottom, and send “Hanna now works at Acme.” Open Review to approve. Send “One day later.” to advance the example clock. Date arithmetic uses fictional calendar days, independent of your phone time zone. These three exact patterns are demonstrations. Other demo replies are scripted.

Use the message dots to edit, truncate, branch or reroll. Select the original in Chats to return. The plus button opens persona, pinned summary and prompt inspection. Changing a field manually always overrides its policy. Save before opening another panel. Choose Review for high-impact details. Exact quote matching verifies text exists, not that a model interpreted it correctly. Review the history regularly.

## Live inference

Set GEMINI_API_KEY or OPENROUTER_API_KEY in .env and restart. For a trusted OpenAI-compatible service set OPENAI_BASE_URL to the base including /v1 and optionally set OPENAI_API_KEY. Use HTTPS for remote endpoints. In the sliders menu choose the provider and supply an exact model ID. Gemini uses its OpenAI compatibility route. Both narrative and tracker use the same connection. With tracking enabled every successful reply can trigger a second billed request using the profile model or the narrative model by default. Active character fields and messages go to the selected service. Never put credentials in a card. The hidden .env file, SQLite database, exports and browser drafts are plaintext. Keep them private. No credentials are supplied.

## Data model and limits

SQLite holds one revisioned JSON workspace. A card retains its raw import, mapped fields and greetings. Every story snapshots the fields and has its own messages, policy, event log, review queue and persona. Forks copy the retained prefix, roll back later field events and clear the pinned summary for earlier forks. Manual changes are anchored to the last message. Forking before a confirmed change removes it. Settings are global. One generation runs at a time. The browser polls for output. Reload after a connection loss. A server restart preserves committed messages but drops in-flight work. Stop the server and copy reverie.sqlite for a restorable backup. JSON workspace export is for inspection and portability, with no full restore UI yet.

Import accepts common JSON cards, arrays, and characters arrays in top-level, profile or data objects. Inspect the mapping before accepting. Skipped entries may be missing supported keys. Artwork, lorebooks and custom sections are not automatically mapped. A prose description can still contain stale facts. Edit it in the active board if needed. The original Wyvern export schema is unverified. A 50 MB server request ceiling and browser storage limits apply. Test a small sample before bulk use.

Prompt assembly includes current nonempty fields, pinned summary and recent whole turns within a rough character budget. No semantic retrieval or automatic scene summaries yet. Phrase controls instruct and flag, never guarantee suppression. Time changes require explicit evidence or manual edits. There is no continuous clock. The HTML preview is separate, uses browser storage when available and cannot call live providers.

## Verification and roadmap

Run `node --test test.js` from this directory. Tests cover branch rollback, evidence, policy, dates, greetings, simulated provider streaming, revision conflict and SQLite restart. Live endpoints, Android keyboard layout and private remote access need device testing. Next priorities are validating the real export, extracting mutable fields from prose, incremental storage for large libraries, keeping retrieval branch-specific, scene summaries, model usage accounting and repetition controls.
