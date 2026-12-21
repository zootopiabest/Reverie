# Reverie 0.2 • mobile roleplay

## GitHub Pages

Open [Reverie](https://zootopiabest.github.io/Reverie/docs/index.html). The page is public. Its browser mode talks directly to OpenRouter. No PC server is needed for Pages.

1. Tap **Choose model** below the conversation. Search the live OpenRouter catalog or use **+ Model** for an exact ID. Stars keep favorites. Select a model and adjust its settings. Blank sampling controls use provider defaults. Catalog models filter sampling controls from supported_parameters. Manual IDs without catalog data are unverified. Explicit DeepSeek thinking settings further narrow common options. Default mode and effective parameters vary by provider.
2. Enable **Request Flex processing** if desired. Save & use model. The app submits service_tier=flex without creating a custom endpoint. Availability varies. Message metadata shows the reported tier, cost and token total when supplied. An unconfirmed label does not guarantee a discount. Catalog prices are base rates. Reverie does not silently retry without Flex.
3. Supply a dedicated, spending-limited OpenRouter key through **Connect OpenRouter**. By default it stays in memory. Enter a unique passphrase to save an encrypted device copy (Web Crypto AES-GCM, PBKDF2-SHA256). After refresh, unlock it with the passphrase. This protects only the stored key, not chats or an unlocked page. Remove the copy in connection settings. Other tabs may still be unlocked. Do not paste it into a chat or commit it. The key is sent only to OpenRouter. Only send private context to a provider you trust. The provider receives selected history, active fields and prompt text. The optional profile tracker makes a second request with active fields and two recent turns. A separately selected tracker uses its own saved Flex preference.
4. Tap **Characters → Import**. Select PNG, CharX or JSON files, review and import, then tap a character and choose a greeting. Open **+** for persona, summary, prompt inspection and retry. Tap the character name to edit the active profile and review changes. The original card stays separate.
5. Use **Chats → Export workspace JSON** for a portable copy. Browser data is local to this origin and browser profile. IndexedDB is shared with other apps on this GitHub Pages origin. Use a dedicated origin or private server for sensitive data. Clearing site data loses local stories. There is no cross-device sync, full restore UI or reliable background generation on Pages. Keep one tab open during generation. Errors preserve the sent turn for retry.

## Card support

PNG reads ccv3 before chara, including compressed and international text. CharX reads card.json from a single regular ZIP with stored or deflated entries plus a primary embedded icon. Maximum 80 MB per file, 4096 ZIP members, 8 MB card JSON in ZIP and 16 MB extracted icon. JSON accepts common cards and arrays. Main portraits become browser thumbnails. Original JSON is retained. Extra media, scripts, lore activation and advanced templates are inactive. Basic {{char}} and {{user}} placeholders expand. Review cards and pinned instructions before sending. A Wyvern account export has not been tested.

## Build and verification

Run `node build.mjs` after changing public files. Commit the rebuilt docs/index.html with the sources. Pages can serve main /docs directly or main root via the redirect. Run `node --test test.js` with Node 24. The suite uses local fixtures and stubbed streams without paid credentials.

## Optional private server

Install Node.js 24 on the host. Extract the entire folder before starting. Double-click Start.cmd on Windows or run `node --env-file-if-exists=.env server.js` in this folder. There are no npm dependencies. Local address is http://127.0.0.1:8787. Keep the process running. The bundled Hanna conversation is fictional sample data. The sample uses initials. No personal screenshots are bundled.

For your phone, sign into your private Tailscale network on both devices. Restrict access to your own devices. Run `tailscale serve --bg http://127.0.0.1:8787` on the host. Copy .env.example to .env and set REVERIE_HOST to the exact hostname from Serve, without https:// or a trailing slash. Restart Reverie. Open the private HTTPS address in Android Chrome and use Add to Home screen. The manifest is included. There is no offline server mode. Never publish the port or use Funnel. There is no app login. Anyone who can access the service can read, change and export the workspace and incur provider charges.


On the server set OPENROUTER_API_KEY in .env and select a model in AI models. Demo mode is available for testing on the server. For Gemini or custom endpoints, use Settings → Other server connections and GEMINI_API_KEY or OPENAI_BASE_URL with OPENAI_API_KEY respectively. Restart after changing .env. Use HTTPS for remote endpoints. Never put keys in public files. Server data and backups are plaintext.

## Data model and limits

SQLite holds one revisioned JSON workspace. A card retains its raw import, mapped fields and greetings. Every story snapshots the fields and has its own messages, policy, event log, review queue and persona. Forks copy the retained prefix, roll back later field events and clear the pinned summary for earlier forks. Manual changes are anchored to the last message. Forking before a confirmed change removes it. Settings are global. One generation runs at a time. The browser polls for output. Reload after a connection loss. A server restart preserves committed messages but drops in-flight work. Stop the server and copy reverie.sqlite for a restorable backup. JSON workspace export is for inspection and portability, with no full restore UI yet.


Prompt assembly uses an estimated character budget and recent whole messages. Style restrictions guide and flag rather than guarantee suppression. Next steps include automatic scene summaries, branch-aware retrieval, exact token accounting, more card extensions and Android background recovery.
