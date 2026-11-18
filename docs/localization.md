# Language packs

The UI supports Korean (`ko`), English (`en`), Japanese (`ja`), and Simplified Chinese (`zh`). Regional system tags such as `ko-KR`, `ja-JP`, and `zh-TW` map to their supported base language; all Chinese variants currently use the Simplified Chinese pack. An unsupported system language falls back to English. The first supported entry in `navigator.languages` wins.

An explicit choice in Options → Language takes precedence over system detection. It is saved separately from gameplay settings in `localStorage['polytris-language']`. If storage is unavailable the selection remains active for the current session. Tutorial completion remains independent of language.

Editable UTF-8 JSON packs live in `src/lib/locales/`. Korean source phrases are stable message keys. Numbered placeholders such as `{0}` preserve dynamic values and can be reordered in other languages. All four packs must have identical keys and placeholder sets; tests enforce this. Missing translations fall back to English, then the source key. Never translate chat messages, player names, controller hardware names, addresses, or credentials.

`src/lib/services/i18n.ts` owns detection, persistence, translation and locale metadata. Use `tr(key, values)` for UI messages. Options keeps its current tab when the locale changes. Other screens are recreated with the chosen language so module-local menu text and cached DOM raster lettering are refreshed together. Language changes are available from Options, outside active matches.

Remote players send their preferred language over the existing validated room metadata channel. The host scopes translation synchronously to that player's canvas with `withLanguage`, without changing the host's language store, DOM language, game rules or random sequence. Stale controller generations cannot change another participant's language. Local players on the same device share that device's language. Canvas streaming and input settings are otherwise unchanged.

To add a language, supply a complete JSON pack, register it in `packs` and `localeOptions`, extend the `Locale` union, and add its tag to the server's accepted `remote-control` language list. Include a browser language detection and room relay test for the new tag.
