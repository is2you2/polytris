import { createRtcSettings } from './rtc-settings.js';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { discoverAddresses, networkInfo, invitationUrls, originFor } from './network.js';
import { createRooms, roomSnapshot, tokenMatches, validateSignal, ProtocolError, requireValue } from './rooms.js';

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.map': 'application/json' };
function json(res, status, data) {
 if (res.destroyed) return;
 res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
 res.end(JSON.stringify(data));
}
async function body(req, maxBytes = 4096) {
 requireValue(req.headers['content-type']?.split(';')[0].trim() === 'application/json', 'INVALID_CONTENT_TYPE', 'Use application/json.', 415);
 const chunks = await new Promise((resolve, reject) => {
  let size = 0;
  const chunks = [];
  req.on('data', chunk => {
   size += chunk.length;
   if (size > maxBytes) { reject(new ProtocolError('BODY_TOO_LARGE', 'Request body is too large.', 413)); return; }
   chunks.push(chunk);
  });
  req.on('end', () => resolve(chunks));
  req.on('error', reject);
  req.on('aborted', () => reject(new ProtocolError('REQUEST_ABORTED', 'Request aborted.')));
 });
 try {
  const value = JSON.parse(Buffer.concat(chunks).toString());
  requireValue(value && typeof value === 'object' && !Array.isArray(value), 'INVALID_JSON', 'Expected a JSON object.');
  return value;
 } catch (error) { if (error instanceof ProtocolError) throw error; throw new ProtocolError('INVALID_JSON', 'Invalid JSON.'); }
}

export function createPolytrisServer({ addresses = discoverAddresses(), clientPort, staticDir = fileURLToPath(new URL('./build', import.meta.url)), heartbeatMs = 15_000, joinTimeoutMs = 5_000, pendingRoomMs = 60_000, maxRooms = 64, rtcSettingsPath } = {}) {
 const rtcSettings = createRtcSettings(rtcSettingsPath);
 const rooms = createRooms({ maxRooms, pendingRoomMs });
 const peers = new Set();
 let port = 0, timer, stopping = false;
 const network = () => ({...networkInfo(addresses, port, clientPort ?? port),externalAddress:rtcSettings.get().externalAddress});
 const publicRoom = room => ({ ...roomSnapshot(room), joinUrls: invitationUrls(network(), room.id) });
 function send(peer, message) {
  if (!peer || peer.ws.readyState !== WebSocket.OPEN) return;
  if (peer.ws.bufferedAmount > 1_048_576) { peer.ws.terminate(); return; }
  peer.ws.send(JSON.stringify(message));
 }
 function roomPeers(room) { return [room.host, ...room.slots.map(s => s.peer)].filter(Boolean); }
 function broadcast(room, message) { for (const peer of roomPeers(room)) send(peer, message); }
 function closeRoom(room, reason) {
  rooms.remove(room);
  for (const peer of roomPeers(room)) {
   peer.room = null;
   send(peer, { type: 'room-closed', roomId: room.id, reason });
   peer.ws.close(1000, reason);
  }
  room.host = null;
  for (const slot of room.slots) slot.peer = null;
 }
 function detach(peer) {
  clearTimeout(peer.joinTimer);
  peers.delete(peer);
  const room = peer.room;
  if (!room) return;
  peer.room = null;
  if (room.host === peer) { closeRoom(room, 'host-disconnected'); return; }
  const slot = room.slots.find(s => s.peer === peer);
  if (!slot) return;
  slot.peer = null;
  // The host must release held buttons and close the old RTCPeerConnection for this generation.
  send(room.host, { type: 'peer-left', roomId: room.id, playerId: slot.playerId, generation: slot.generation, releaseAll: true });
  broadcast(room, { type: 'room-state', room: publicRoom(room) });
 }
 function handle(peer, message) {
  requireValue(message && typeof message === 'object' && !Array.isArray(message), 'INVALID_MESSAGE', 'Expected a JSON object.');
  if (message.type === 'join') {
   requireValue(!peer.room, 'ALREADY_JOINED', 'This connection already joined a room.');
   requireValue(typeof message.roomId === 'string' && /^[a-f0-9]{12}$/.test(message.roomId), 'INVALID_ROOM_ID', 'Invalid room ID.');
   rooms.prune();
   const room = rooms.get(message.roomId);
   requireValue(message.role === 'host' || message.role === 'participant', 'INVALID_ROLE', 'Invalid role.');
   if (message.role === 'host') {
    requireValue(tokenMatches(room.hostToken, message.hostToken), 'INVALID_HOST_TOKEN', 'Invalid host token.', 403);
    requireValue(!room.host, 'HOST_CONNECTED', 'The host is already connected.', 409);
    room.host = peer; peer.playerId = 0; peer.generation = 0;
   } else {
    requireValue(room.host, 'HOST_NOT_READY', 'The host must join first.', 409);
    if(message.viewport!==undefined)requireValue(message.viewport&&Number.isFinite(message.viewport.width)&&Number.isFinite(message.viewport.height)&&message.viewport.width>=160&&message.viewport.width<=7680&&message.viewport.height>=160&&message.viewport.height<=7680&&(message.viewport.pixelRatio===undefined||Number.isFinite(message.viewport.pixelRatio)&&message.viewport.pixelRatio>=.25&&message.viewport.pixelRatio<=8),'INVALID_VIEWPORT','Invalid viewport.');
    const slot = room.slots.find(s => !s.peer && !s.local && (!room.match || room.match.playerIds.includes(s.playerId)));
    requireValue(slot, 'ROOM_FULL', 'No controller slot is available.', 409);
    slot.peer = peer; slot.generation++; peer.playerId = slot.playerId; peer.generation = slot.generation;
   }
   peer.room = room; peer.role = message.role;
   clearTimeout(peer.joinTimer);
   send(peer, { type: 'joined', role: peer.role, playerId: peer.playerId, generation: peer.generation, room: publicRoom(room), rtcConfiguration: {iceServers:rtcSettings.get().iceServers} });
   if (peer.role === 'participant') send(room.host, { type: 'peer-joined', rtcConfiguration: {iceServers:rtcSettings.get().iceServers}, roomId: room.id, playerId: peer.playerId, generation: peer.generation, ...(message.viewport?{viewport:{width:Math.round(message.viewport.width),height:Math.round(message.viewport.height),...(message.viewport.pixelRatio===undefined?{}:{pixelRatio:message.viewport.pixelRatio})}}:{}) });
   broadcast(room, { type: 'room-state', room: publicRoom(room) });
   return;
  }
  requireValue(peer.room, 'NOT_JOINED', 'Join a room first.');
  const room = peer.room;
  if(message.type==='configure-room'||message.type==='set-team'){
   requireValue(peer.role==='host'&&!room.match,'HOST_ONLY','Only the host can configure a lobby.',403);
   if(message.type==='configure-room'){
    const count=message.playerCount;requireValue(Number.isInteger(count)&&count>=2&&count<=64,'INVALID_PLAYER_COUNT','Use 2–64 players.');
    requireValue(!room.slots.some(s=>s.playerId>=count&&(s.peer||s.local)),'ROOM_FULL','An occupied controller cannot be removed.');
    room.slots=Array.from({length:count-1},(_,i)=>room.slots[i]??{playerId:i+1,generation:0,peer:null,local:false,computer:null});room.playerCount=count;room.teamMode=room.mode==='versus'&&message.teamMode===true;
   }else{requireValue(room.teamMode&&['A','B','C','D'].includes(message.team),'INVALID_REQUEST','Invalid team.');if(message.playerId===0)room.hostTeam=message.team;else{const s=room.slots.find(s=>s.playerId===message.playerId);requireValue(s,'INVALID_REQUEST','Unknown controller.');s.team=message.team;}}
   send(peer,{type:'controller-configured',requestId:message.requestId,playerId:message.playerId??0,generation:0});broadcast(room,{type:'room-state',room:publicRoom(room)});return;
  }
  if (message.type === 'configure-computer') {
   requireValue(peer.role === 'host', 'HOST_ONLY', 'Only the host can assign computers.', 403);
   requireValue(room.mode === 'versus' && !room.match, 'INVALID_REQUEST', 'Computers can be configured before a versus match.');
   requireValue(typeof message.requestId === 'string' && message.requestId.length <= 64, 'INVALID_REQUEST', 'A request id is required.');
   requireValue(message.level === null || ['easy','normal','hard'].includes(message.level), 'INVALID_REQUEST', 'Invalid computer difficulty.');
   const slot=room.slots.find(s=>s.playerId===message.playerId);
   requireValue(slot && !slot.peer && (!slot.local || slot.computer), 'ROOM_FULL', 'The controller is occupied.',409);
   if(slot.computer)requireValue(slot.generation===message.generation,'STALE_GENERATION','The controller has been replaced.',409);
   else requireValue(message.level!==null,'ROOM_FULL','No computer is connected.',409);
   if(!slot.computer)slot.generation++;
   slot.computer=message.level;slot.local=message.level!==null;
   send(peer,{type:'computer-configured',requestId:message.requestId,playerId:slot.playerId,generation:slot.generation});
   broadcast(room,{type:'room-state',room:publicRoom(room)});return;
  }
  if (message.type === 'claim-local' || message.type === 'release-local') {
   requireValue(peer.role === 'host', 'HOST_ONLY', 'Only the host can assign local controllers.', 403);
   requireValue(typeof message.requestId === 'string' && message.requestId.length <= 64, 'INVALID_REQUEST', 'A request id is required.');
   const claiming = message.type === 'claim-local';
   requireValue(!claiming||1+room.slots.filter(s=>s.local&&!s.computer).length<4,'ROOM_FULL','This device supports four local controllers.');
   const slot = claiming
    ? room.slots.find(s => !s.peer && !s.local && (message.playerId === undefined || s.playerId === message.playerId) && (!room.match || room.match.playerIds.includes(s.playerId)))
    : room.slots.find(s => s.playerId === message.playerId && s.local && !s.computer);
   requireValue(slot, 'ROOM_FULL', 'No controller slot is available.', 409);
   if (!claiming) requireValue(slot.generation === message.generation, 'STALE_GENERATION', 'The controller has been replaced.', 409);
   slot.local = claiming;
   if (claiming) slot.generation++;
   send(peer, {type: claiming ? 'local-claimed' : 'local-released', requestId: message.requestId, playerId:slot.playerId, generation:slot.generation});
   broadcast(room, {type:'room-state',room:publicRoom(room)});
   return;
  }
  if (message.type === 'start') {
   requireValue(peer.role === 'host', 'HOST_ONLY', 'Only the host can start a match.', 403);
   requireValue(!room.match, 'MATCH_ALREADY_STARTED', 'This match has already started.', 409);
   requireValue(room.slots.some(slot => slot.peer || slot.local), 'MATCH_NOT_READY', 'At least two controllers must be connected.', 409);
   const teams=Object.fromEntries([[0,room.hostTeam??'A'],...room.slots.filter(s=>s.peer||s.local).map(s=>[s.playerId,s.team??(s.playerId%2?'B':'A')])]);
   requireValue(!room.teamMode||new Set(Object.values(teams)).size>=2,'MATCH_NOT_READY','Both teams need a player.');
   room.match = { ...(room.teamMode?{teams}:{}), id: randomBytes(8).toString('hex'), seed: randomBytes(4).readUInt32LE(), playerIds: [0,...room.slots.filter(slot=>slot.peer || slot.local).map(slot=>slot.playerId)], sequenceVersion: 1, startedAt: new Date().toISOString() };
   broadcast(room, { type: 'match-start', roomId: room.id, match: room.match });
   broadcast(room, { type: 'room-state', room: publicRoom(room) });
   return;
  }
  if (message.type === 'drop-peer') {
   requireValue(peer.role === 'host', 'HOST_ONLY', 'Only the host can release a controller.', 403);
   const slot = room.slots.find(s => s.playerId === message.to);
   requireValue(slot?.peer, 'PEER_NOT_CONNECTED', 'The controller slot is empty.', 409);
   requireValue(slot.generation === message.generation, 'STALE_GENERATION', 'The controller slot has been replaced.', 409);
   const departing=slot.peer;detach(departing);send(departing,{type:'left',reason:'connection-lost'});departing.ws.close(1000,'connection-lost');return;
  }
  if (message.type === 'signal') {
   const signal = validateSignal(message.signal, peer.role);
   let destination;
   if (peer.role === 'host') {
    const slot = room.slots.find(s => s.playerId === message.to);
    requireValue(slot?.peer, 'PEER_NOT_CONNECTED', 'The controller slot is empty.', 409);
    requireValue(message.generation === slot.generation, 'STALE_GENERATION', 'The controller slot has been replaced.', 409);
    destination = slot.peer;
   } else {
    requireValue(message.to === undefined || message.to === 0, 'INVALID_TARGET', 'Participants can signal only the host.', 403);
    destination = room.host;
   }
   send(destination, { type: 'signal', roomId: room.id, from: peer.playerId, to: destination.playerId, generation: peer.role === 'host' ? destination.generation : peer.generation, signal });
   return;
  }
  if (message.type === 'remote-control') {
   requireValue(peer.role === 'participant', 'PARTICIPANT_ONLY', 'Only a participant can send viewer metadata.', 403);
   const c=message.control;let control;
   if(c?.type==='viewer-ready')control={type:'viewer-ready'};
   else if(c?.type==='language'&&['ko','en','ja','zh'].includes(c.language))control={type:'language',language:c.language};
   else if(c?.type==='viewport'&&Number.isFinite(c.width)&&Number.isFinite(c.height)&&c.width>=160&&c.width<=7680&&c.height>=160&&c.height<=7680&&(c.pixelRatio===undefined||Number.isFinite(c.pixelRatio)&&c.pixelRatio>=.25&&c.pixelRatio<=8))control={type:'viewport',width:c.width,height:c.height,...(c.pixelRatio===undefined?{}:{pixelRatio:c.pixelRatio})};
   else if(c?.type==='pointer'&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&c.x>=0&&c.x<=1&&c.y>=0&&c.y<=1)control={type:'pointer',x:c.x,y:c.y};
   requireValue(control,'INVALID_CONTROL','Invalid viewer metadata.');
   send(room.host,{type:'remote-control',from:peer.playerId,generation:peer.generation,control});return;
  }
  if (message.type === 'chat') {
   requireValue(typeof message.text === 'string' && message.text.trim().length > 0 && message.text.length <= 1000, 'INVALID_CHAT', 'Chat must contain 1–1000 characters.');
   const now = Date.now();
   peer.chatTimes = peer.chatTimes.filter(t => now - t < 10_000);
   requireValue(peer.chatTimes.length < 5, 'CHAT_RATE_LIMIT', 'Too many chat messages.', 429);
   peer.chatTimes.push(now);
   broadcast(room, { type: 'chat', roomId: room.id, from: peer.playerId, generation: peer.generation, text: message.text.trim(), timestamp: new Date(now).toISOString() });
   return;
  }
  if (message.type === 'leave') { detach(peer); send(peer, { type: 'left' }); peer.ws.close(1000, 'left-room'); return; }
  throw new ProtocolError('UNKNOWN_MESSAGE', 'Unknown message type.');
 }
 const http = createServer(async (req, res) => {
  try {
   const url = new URL(req.url, 'http://localhost');
   res.setHeader('Access-Control-Allow-Origin', '*');
   if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
   if (url.pathname === '/api/rtc-settings') {
    // Settings administration belongs to the server's own machine, not guests.
    const remote = req.socket.remoteAddress?.replace(/^::ffff:/, '');
    const local = remote === '127.0.0.1' || remote === '::1' || discoverAddresses().some(entry=>entry.address===remote);
    requireValue(local, 'HOST_ONLY', '서버 PC에서 설정해주세요.', 403);
    // Prevent a foreign website from changing local server settings.
    if(req.headers.origin) {
     let origin;try { origin = new URL(req.headers.origin); } catch {}
     requireValue(origin && origin.protocol === 'http:' && [req.headers.host, `localhost:${clientPort ?? port}`, `127.0.0.1:${clientPort ?? port}`, ...discoverAddresses().map(entry=>new URL(originFor(entry.address,clientPort ?? port)).host)].includes(origin.host), 'HOST_ONLY', '서버 PC에서 설정해주세요.', 403);
    }
    if(req.method === 'GET') { json(res,200,rtcSettings.get());return; }
    if(req.method === 'PUT') {
     const settings=await rtcSettings.set(await body(req,65536));
     for(const room of rooms.values()){
      broadcast(room,{type:'rtc-settings',rtcConfiguration:{iceServers:settings.iceServers}});
      broadcast(room,{type:'room-state',room:publicRoom(room)});
     }
     json(res,200,settings);return;
    }
    throw new ProtocolError('METHOD_NOT_ALLOWED','Method not allowed.',405);
   }
   if (req.method === 'GET' && url.pathname === '/api/health') { json(res, 200, { ok: true }); return; }
   if (req.method === 'GET' && url.pathname === '/api/network') { json(res, 200, network()); return; }
   if (req.method === 'POST' && url.pathname === '/api/rooms') {
    rooms.prune(); const room = rooms.create(await body(req)); json(res, 201, { ...publicRoom(room), hostToken: room.hostToken }); return;
   }
   const roomPath = /^\/api\/rooms\/([a-f0-9]{12})$/.exec(url.pathname);
   if (req.method === 'GET' && roomPath) { rooms.prune(); json(res, 200, publicRoom(rooms.get(roomPath[1]))); return; }
   if (url.pathname.startsWith('/api/') || url.pathname === '/ws') { json(res, 404, { error: 'NOT_FOUND' }); return; }
   requireValue(req.method === 'GET' || req.method === 'HEAD', 'METHOD_NOT_ALLOWED', 'Method not allowed.', 405);
   let root;
   try { root = await realpath(staticDir); } catch {
    if (url.pathname === '/') { json(res, 200, { message: 'Development API server. Run npm run dev for the client. Static files will be served from server/build when present.', network: network() }); return; }
    throw new ProtocolError('NOT_FOUND', 'Static build is not present.', 404);
   }
   let path;
   try { path = decodeURIComponent(url.pathname); } catch { throw new ProtocolError('INVALID_PATH', 'Invalid path.'); }
   requireValue(!path.includes('\0') && !path.includes('\\'), 'INVALID_PATH', 'Invalid path.');
   const requested = resolve(root, `.${path === '/' ? '/index.html' : path}`);
   requireValue(requested.startsWith(`${root}${sep}`), 'NOT_FOUND', 'Not found.', 404);
   let file, info;
   try { file = await realpath(requested); info = await stat(file); } catch { throw new ProtocolError('NOT_FOUND', 'Not found.', 404); }
   requireValue(file.startsWith(`${root}${sep}`) && info.isFile(), 'NOT_FOUND', 'Not found.', 404);
   res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Content-Length': info.size, 'Cache-Control': path.startsWith('/_app/immutable/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
   if (req.method === 'HEAD') res.end(); else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch (error) { json(res, error instanceof ProtocolError ? error.status : 500, { error: error instanceof ProtocolError ? error.code : 'INTERNAL_ERROR', message: error instanceof ProtocolError ? error.message : 'Internal server error.' }); }
 });
 http.requestTimeout = 10_000;
 const ws = new WebSocketServer({ noServer: true, maxPayload: 65_536, perMessageDeflate: false });
 http.on('upgrade', (req, socket, head) => {
  let path;
  try { path = new URL(req.url, 'http://localhost').pathname; } catch { socket.destroy(); return; }
  const rejection = stopping ? 'SERVER_STOPPING' : path !== '/ws' ? 'INVALID_WS_PATH'  : peers.size >= 256 ? 'SERVER_FULL' : null;
  if (rejection) {
   console.warn(`[Polytris WS] ${rejection}; origin=${req.headers.origin ?? '(none)'}; host=${req.headers.host ?? '(none)'}; local=${req.socket.localAddress}:${req.socket.localPort}`);
   const message = JSON.stringify({ error: rejection });
   socket.end(`HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(message)}\r\n\r\n${message}`);
   return;
  }
  ws.handleUpgrade(req, socket, head, client => ws.emit('connection', client));
 });
 ws.on('connection', socket => {
  const peer = { ws: socket, room: null, alive: true, chatTimes: [], windowAt: Date.now(), messages: 0 };
  peers.add(peer);
  peer.joinTimer = setTimeout(() => { socket.close(1008, 'join-timeout'); socket.terminate(); }, joinTimeoutMs);
  peer.joinTimer.unref();
  socket.on('pong', () => { peer.alive = true; });
  socket.on('close', () => detach(peer));
  socket.on('error', () => { detach(peer); socket.terminate(); });
  socket.on('message', (raw, binary) => {
   let message;
   try {
    requireValue(!binary, 'INVALID_MESSAGE', 'Use JSON text messages.');
    const now = Date.now();
    if (now - peer.windowAt >= 1000) { peer.windowAt = now; peer.messages = 0; }
    requireValue(++peer.messages <= 240, 'RATE_LIMIT', 'Too many messages.', 429);
    try { message = JSON.parse(raw.toString()); } catch { throw new ProtocolError('INVALID_JSON', 'Invalid JSON.'); }
    handle(peer, message);
   } catch (error) {
    send(peer, { type: 'error', requestId: typeof message?.requestId === 'string' ? message.requestId : undefined, code: error instanceof ProtocolError ? error.code : 'INTERNAL_ERROR', message: error instanceof ProtocolError ? error.message : 'Internal server error.' });
    if (!(error instanceof ProtocolError) || error.code === 'RATE_LIMIT') socket.close(1008, 'protocol-error');
   }
  });
 });
 return {
  http, ws,
  network,
  async start({ port: requestedPort = 8101, host = '0.0.0.0' } = {}) {
   await new Promise((resolve, reject) => { http.once('error', reject); http.listen(requestedPort, host, () => { http.off('error', reject); resolve(); }); });
   port = http.address().port;
   timer = setInterval(() => {
    rooms.prune();
    for (const peer of peers) { if (!peer.alive) { detach(peer); peer.ws.terminate(); } else { peer.alive = false; peer.ws.ping(); } }
   }, heartbeatMs);
   timer.unref();
   return network();
  },
  async stop() {
   stopping = true; clearInterval(timer);
   for (const room of [...rooms.values()]) closeRoom(room, 'server-stopping');
   for (const peer of peers) { clearTimeout(peer.joinTimer); peer.ws.terminate(); }
   await new Promise(resolve => ws.close(resolve));
   if (http.listening) await new Promise(resolve => { http.close(resolve); http.closeIdleConnections(); });
  }
 };
}
