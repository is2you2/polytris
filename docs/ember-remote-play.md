# Ember Remote Play v1

Polytris can be deployed as Svelte static files on HTTPS. Open it from Ember's module view, for example:

```
http://HOST:PORT/pwa/?module=https%3A%2F%2Fgames.example.com%2Fpolytris%2F
```

Start VS or CO-OP in the game. The host browser owns the roster, local/computer slots, match seed and all simulation. Its QR points to Ember's anonymous receiver (`/pwa/?target=remoteplay&server=...&room=...`). Participants never fetch the game website. Static hosting must permit framing and preserve the game's asset base path.

Ember must include the Remote Play v1 implementation. There is no fallback from an embedded module to HTTP requests against the game's static host. Outside an iframe, the existing standalone developer server remains available; its ICE configuration API is retained for compatibility, but the game's ICE editor has been removed. Production module play uses Ember's managed ICE list only.

## Public module SDK

`src/lib/services/ember-module.ts` is the typed SDK; Ember publishes the equivalent ESM at `/pwa/remote-play-sdk.js`. Bundle the SDK into the game's HTTPS deployment; do not import it at runtime from an HTTP LAN address. Import `connectEmberModule()` and call it once for the module page lifetime, including offline play. The parent and iframe authenticate their window/origin relationship and transfer a dedicated MessagePort. No account token is exposed.

```js
const ember = await connectEmberModule();
ember.onEvent(event => { /* rp:data, rp:peer-left, rp:closed, configuration */ });
const descriptor = {
  version: 1, id: 'my-game', title: 'My Game', inputSettings: true,
  controls: [{ id: 'a', label: 'A' }, { id: 'x', label: 'C', binding: 'c' }]
};
// Publish immediately: no room, server discovery or network connection required.
await ember.request('describe', { descriptor });
const info = await ember.request('open', {
  roomId: '012345abcdef', // 12 random hexadecimal characters; host generates
  descriptor
});
// info: peerId, hostId, descriptor, rtcConfiguration, joinUrls
ember.send(remotePeerId, { /* application message */ });
await ember.request('close'); // leave the room; keep offline controls and mappings
// Only when unloading the module page:
ember.dispose();
```

Available requests: `describe`, `open`, `configuration`, `close`. `describe` registers the game descriptor and immediately publishes its stored input configuration without opening a room. Reuse the same SDK connection for later rooms; `close` restores the offline descriptor, while `dispose` ends the page session. `send(to, data)` relays small signaling/metadata packets through Ember. Host-to-participant is targeted; participant-to-participant messages are never relayed. Each socket has a distinct anonymous ID, including multiple localhost connections. Missing-room joins fail instead of creating a room.

## Receiver wire contract

The generic receiver implements the following host messages. Ember does not inspect game rules or persist scores.

- Participant sends `join` with `viewport:{width,height,pixelRatio}`. Host replies `joined` with `playerId`, `generation`, and `rtcConfiguration:{iceServers}` before creating the offer.
- Host sends `signal:{type:'offer',sdp}`; receiver sends `signal:{type:'answer',sdp}`. Either sends `signal:{type:'ice',candidate}`. Envelope includes `generation`; the game adapter rejects stale connections.
- Host supplies send-only video/audio tracks at 30fps and creates an unordered `input` data channel with `maxRetransmits:0`. The receiver drains decoded frames and displays the latest frame on a pixelated canvas; audio plays separately.
- Data channel messages: `{type:'press'|'release',button,source}`, `{type:'releaseAll'}`, or `{type:'axis',axis,value,source}`. `binding` controls the emitted button name; default is the canonical input ID. Game-specific adapters translate these values into game actions. Send releases on blur, backgrounding, settings, or exit.
- WS metadata uses `remote-control` with `viewer-ready`, `viewport`, `language`, or normalized `pointer`. Host may publish `chat`, `match-start`, `room-state`, `room-closed`; these do not alter game rules in the receiver.
- ICE changes arrive at the module as `configuration`; the host publishes `rtc-settings` with `rtcConfiguration` to its receivers and restarts ICE. An empty list is authoritative, not a request for a public STUN fallback.

Common controls: up/down/left/right, a/b/x/y, l1/r1/l2/r2, start/select, l3/r3, leftX/leftY/rightX/rightY. Unused configuration rows are disabled. Keyboard/pad mappings are saved locally per game ID. Mobile layouts use only declared buttons; directions support diagonals. Chat and leave are Ember controls rather than game buttons.

## Transport and lifecycle

Ember handles `/remote-play` on its existing HTTP/WS port, with independent anonymous sessions and temporary rooms. It stores only routing state and the game descriptor. 64KiB packet limit, bounded outgoing buffers, 240 messages/5 seconds/socket, heartbeat and join timeout protect other Ember functions. Media and gameplay input remain WebRTC, never WS.

Removing the module, leaving multiplayer, or closing its parent releases that dedicated socket. Host disappearance closes the temporary room. Participant disappearance frees the corresponding game controller. Rejoining uses a new anonymous ID and a new generation, not an account identity.

Host-managed ICE is read from Ember IndexedDB and delivered via MessagePort. TURN credentials are needed by the connected peers and are not included in QR/query parameters. Do not put long-lived sensitive credentials into the public descriptor.

HTTP localhost is supported. A LAN HTTP participant can receive media and use keyboard/touch without loading an HTTPS game iframe. Gamepad availability is still subject to browser secure-context policy; use trusted HTTPS on Ember for clients that require it. Physical gamepad and mobile hardware need device testing. No camera or microphone permission is requested by the remote receiver.

## Validation

Polytris: `npm run check`, `npm test`, `npm run build`.
Ember: compile its server using `node node_modules/typescript/bin/tsc -p server/tsconfig.json`, run `node --test server/remote-play.test.cjs`, and build its static client with `BUILD_TARGET=server node node_modules/vite/bin/vite.js build` (avoids destructive packaging scripts).

## Build and run the Ember host

In the Ember repository, run `npm run build:remote-play`. This builds the public SDK, compiles the shared-port server, builds the `/pwa` static client and copies it into `server/build`. It does not delete server data or install dependencies. Then run `node index.js` from `server/` (or rebuild Ember's packaged executable through its normal packaging process). The existing prebuilt `ember-linux` executable is not updated by a source build.

The canonical SDK source is Ember's `src/lib/services/remote-play-sdk.ts`; its ESM is generated by `scripts/build-remote-play-sdk.mjs`. Polytris includes the matching typed v1 client so the two repositories can be built independently.

For LAN guests, configure Ember to listen on a LAN interface (`LISTEN=0.0.0.0` or the desired interface). Loopback-only binding cannot accept another device. The invitation uses Ember's advertised address, not the host game's localhost URL.

## Module bootstrap and connection diagnostics

ICE is not the signaling-server address. The game uses the parent MessagePort, while Ember selects and verifies its own server through `/api/remote-play` (`version:1`, `signalingPath:'/remote-play'`). An explicit `server` in a module quick action is preserved, followed by the runtime local server, the parent origin and the saved self-hosted server address. Only endpoint metadata is read; member credentials are never used.

For a separately hosted Ember UI, launch with `?module=<encoded game URL>&server=<encoded Ember server URL>` when the browser permits that transport. Prefer the server's own `/pwa/` page for HTTP LAN hosting. `open` returns `context:{version,serverOrigin,signalingPath}` together with ICE, room identity and invitation URLs. Rebuild both the Ember server and web client; an older standalone executable does not gain the new API from a game-page update.

The game avoids unsolicited focus before a gesture in an iframe. A denied `focus-without-user-activation` policy does not authorize or reject WebSocket connections. Connection errors are displayed beside Local play and retain their backend address/version cause. Embedded timeouts cover SDK discovery and backend setup rather than racing the discovery timeout.

Advertised invitation addresses are normalized separately from the verified signaling endpoint. Scheme-less hosts inherit the connected server protocol; ws/wss hints become http/https; malformed or credential-bearing hints are ignored and QR generation falls back to the connected server origin. An invalid EXTERNAL/interface hint does not tear down an established room.

## Shared chat API and remote entry UX

Games opt in with `descriptor.chat = true`. Both the module host and receiver then use Ember's same DOM overlay; chat is not part of any canvas/video track. Enter opens a transient input, Enter sends, Escape cancels; the touch chat button does the same. Recent messages fade out after six seconds; history holds at most 50 records. The compact in-play menu exposes history, input configuration, fullscreen, reconnect and leave. Receiver START defaults to Space because Enter belongs to chat.

```js
const ember = await connectEmberModule();
ember.onEvent(event => {
  if (event.type === 'chat-send') {
    // Process as a host-authored chat request in the game's room service.
    // Publish once to the host overlay and fan out the same record to each receiver.
    const record = { from: 0, text: event.text, timestamp: new Date().toISOString() };
    ember.chat.publish(record);
    for (const peer of peers) ember.send(peer, { type: 'chat', ...record });
  }
  if (event.type === 'chat-focus') {
    // Release held keys/axes and suppress local gameplay presses while event.open is true.
    releaseAllInputs();
    chatFocused = event.open;
  }
});
// Called by a game key binding or virtual chat button:
ember.chat.open();
// For participant-originated chat received through rp:data:
// validate/rate-limit it, publish once, and broadcast the authoritative record.
```

The low-level MessagePort methods are `chat:open` and `chat:publish({message})`. Host records contain `from` (controller index 0–31), `text` (1–1000 characters), ISO `timestamp`, and optional `name`. Ember emits `chat-send {text}` and `chat-focus {open}`. The host owns room delivery; Ember owns presentation and focus. No member identity is required. Existing `open/send/close/configuration` methods remain unchanged.

Receivers first see input configuration over the incoming preview. WebRTC connects and renders the lobby, but `viewer-ready` is sent only after the user selects **Enter game**; that gesture starts audio and requests fullscreen. Right-clicking Enter game enters without requesting fullscreen. Reconfiguration uses the same panel with Resume. The host must stream a pre-match scene until its simulation actually starts, rather than exposing an unstarted board or a result menu. Polytris uses `CanvasView.lobby` for this scene and suppresses its legacy DOM/canvas chat whenever Ember manages the room.

All Polytris multiplayer host surfaces now use `remoteResolution`, the same 640×360 landscape / 360×640 portrait budget as receivers. Logical and DOM canvas sizes stay bounded; integer presentation scales source pixels to the available screen. Single-player's independent bitmap budget is unchanged.

### Module server selection

When a module opens a room, Ember reads the shared `servers.value` registry in `global.svelte.ts`. An explicit module `server` parameter takes precedence; otherwise online, non-draft registered servers are checked in registry order before local-runtime and browser-origin fallbacks. Each candidate must expose Remote Play v1 at `/api/remote-play`; unavailable candidates are skipped. The selected origin is returned as `context.serverOrigin` and used for signaling and invitation discovery. Account tokens and saved credentials are never sent to the module or reused for the anonymous Remote Play socket. Selection is a snapshot at room creation; an active room does not migrate when registry status changes.

### Shared-memory modules

For a top-level page with `emberIsolation=1`, Ember serves COOP `same-origin` and COEP `credentialless` from its Node server; other pages retain their existing embedding behavior. CORP is `cross-origin`. Add `emberIsolation=required` to a header-enabled module URL to enter this mode automatically. Its existing service worker adds isolation headers for same-origin static responses explicitly requesting `emberIsolation=1`, preserving push/offline/ZIP VFS behavior. On a secure first load without isolation the client performs at most one worker-bootstrap reload. Cross-origin module iframes delegate `cross-origin-isolated`; modules must provide compatible COEP. CORS policy remains independently controlled by OPENCORS.

For a static module origin without custom response headers, the explicit module URL query `emberIsolation=credentialless` enables a credentialless iframe so that a module's own COI worker can bootstrap. This uses ephemeral module storage and must not be used for games requiring persistent local saves; use a header-enabled origin or a same-origin ZIP/VFS module instead. Ordinary modules retain their existing storage context. Validate actual `crossOriginIsolated` before starting shared-memory WASM. HTTP LAN IP origins cannot bootstrap secure service workers; use HTTPS or loopback for the emulator host. Stream-only guests do not require shared memory.

Modules may request `view:fullscreen` through the MessagePort API in response to a user gesture. Ember requests fullscreen on the top-level `document.documentElement`, including the module and shared chat overlay. While the module slot is active, fullscreen pins `isCleanScreen=true` and `isMenuExpanded=shrink`; it restores the previous values on exit independently of input focus. The browser still enforces fullscreen user activation.

A module may bootstrap its own service worker while the parent is still unisolated, then request `view:require-isolation`. Ember reloads its own isolated top-level URL and preserves the module URL/server selection. The module iframe returns with `emberIsolation=required`; its already-active worker can now supply COEP before the navigation is checked. This supports headerless static module hosting without switching to ephemeral credentialless storage. mGBA uses this bootstrap automatically.

### Module slot and remote controller layout

Remote receivers occupy the same `SubAct=iframe` content slot as ordinary modules. A live remote invitation selects the receiver; otherwise the module address form/viewer is shown. Switching content tabs preserves the connection but releases held inputs, pauses audio and disables remote keyboard/gamepad handlers. Right-clicking the module tab closes the current module or remote connection. Closing a receiver clears its invitation parameters and does not launch a remembered game iframe. Shared remote chat logs use 16px in both orientations.

Invitation links use Ember's configured shared page base (`QRCodeHeader`, including a custom `rootAddress`) and preserve its path, independently from the signaling server in the `server` parameter. Reachable registered server addresses are not replaced by automatically discovered NIC addresses. A configured server `EXTERNAL` address explicitly overrides the advertised backend; discovery is otherwise used to replace loopback for LAN guests. Existing module/room/fragment parameters are removed before constructing the receiver invitation.

### Display policy

A module may declare `display: { mode: 'fixed' | 'adaptive', scaling?: 'integer' | 'fit', pixelated?: boolean }` in its RemoteDescriptor. Missing/unknown policies default to adaptive for compatibility with existing clients such as Polytris.

For `fixed`, Ember keeps the received video's actual native raster, fits it proportionally into the module width/height and anchors it to the top, matching the legacy mGBA receiver. Portrait viewports use the full available width. Explicit integer scaling remains available in physical display pixels. GBA (240×160), GB (160×144) and live source-resolution changes are detected from decoded frames, not hard-coded metadata. Resizing only changes CSS placement and never requests host viewport reconstruction. mGBA advertises fixed/fit/pixelated explicitly.

For `adaptive`, Ember sends the visible viewport at join and resize, and maintains the existing capped receiver raster. The host owns responsive layout and its transmission-resolution limit. `pixelated` defaults to true for both policies; `scaling: 'fit'` allows proportional fractional scaling for fixed streams. Pointer coordinates are normalized against the displayed canvas image, excluding surrounding margins. Both policies keep the latest-frame drain and separate audio path.

Shared game overlays provide a fullscreen toggle beside the chat button on both host and receiver. The toggle targets the top-level document and uses the common menu-state snapshot/restore logic. In embedded mGBA, the native touch controller hides its legacy chat bubble so that only Ember's shared overlay is visible; standalone mGBA retains its own chat control.

`view:enter-fullscreen` enters page fullscreen without toggling an already fullscreen page off. Module start gestures should use it; the shared overlay button uses `view:fullscreen`-equivalent toggle behavior.

### Host input settings

Modules supporting Ember-managed host bindings declare `inputSettings:true` in RemoteDescriptor. Ember shows a host settings button and uses the exact same bindings component as the receiver: gamepad selection, keyboard buttons, pad buttons and optional axes; unsupported controls remain disabled. Bindings persist on Ember's origin as `ember.remote-input.<gameId>`.

The module receives `{type:'input-configuration',config:{keys,pads,axes,padIndex}}` after `describe`, on room creation and on every change, plus `{type:'input-settings',open:true|false}` when the shared editor opens/closes. `keys` maps control IDs to KeyboardEvent.code, `pads` to Gamepad button indices, `axes` to axis indices; `padIndex:-1` means all connected gamepads. The module applies these to its local host controller, releases and suppresses host input while the editor is open, and leaves remote controllers active. Closing the editor restores iframe focus; unloading the module removes the capability. Polytris applies Ember mappings to primary keyboard/gamepad input in both gameplay and menus. Its own options retain only the PC Keyboard 2 editor; parent mappings are never written into the game’s saved primary bindings.

The module iframe also allows sandbox modals (`allow-modals`); browser restrictions for cross-origin native dialogs can still apply.

### Keyboard ownership and departure notices

Ember app-level shortcuts yield to module iframe focus and remote/host input overlays, and to game events that have already been handled (`defaultPrevented`). Game keyboard handlers keep receiving their own events. Returning focus to ordinary Ember controls restores the app shortcuts.

Modules publish controller departure notices through the existing authoritative chat API. mGBA releases the departed slot and broadcasts one System chat entry (`P2 left the game.`, etc.) to the host and remaining controllers. WebSocket departure and RTC disconnect share the same slot removal, preventing duplicate notices; a newly joined controller may reuse the free slot.
