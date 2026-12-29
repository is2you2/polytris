import { randomBytes, timingSafeEqual } from 'node:crypto';

export class ProtocolError extends Error {
 constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
export function requireValue(condition, code, message, status) {
 if (!condition) throw new ProtocolError(code, message, status);
}
export function tokenMatches(expected, actual) {
 if (typeof actual !== 'string') return false;
 const a = Buffer.from(expected), b = Buffer.from(actual);
 return a.length === b.length && timingSafeEqual(a, b);
}
export function createRooms({ maxRooms = 64, pendingRoomMs = 60_000 } = {}) {
 const rooms = new Map();
 return {
  values: () => rooms.values(),
  get(id) {
   const room = rooms.get(id);
   requireValue(room, 'ROOM_NOT_FOUND', 'Room does not exist.', 404);
   return room;
  },
  create({ mode, playerCount }) {
   requireValue(mode === 'versus' || mode === 'coop', 'INVALID_MODE', 'mode must be versus or coop.');
   requireValue(Number.isInteger(playerCount) && playerCount >= 2 && playerCount <= 64, 'INVALID_PLAYER_COUNT', 'playerCount includes the host and must be 2–64.');
   requireValue(rooms.size < maxRooms, 'ROOM_LIMIT', 'Room limit reached.', 503);
   let id;
   do { id = randomBytes(6).toString('hex'); } while (rooms.has(id));
   const room = {
    id, mode, playerCount, hostToken: randomBytes(24).toString('base64url'), host: null,
    expiresAt: Date.now() + pendingRoomMs, match: null,
    slots: Array.from({ length: playerCount - 1 }, (_, i) => ({ playerId: i + 1, generation: 0, peer: null, local: false, computer: null }))
   };
   rooms.set(id, room);
   return room;
  },
  remove(room) { rooms.delete(room.id); },
  prune(now = Date.now()) { for (const room of rooms.values()) if (!room.host && now >= room.expiresAt) rooms.delete(room.id); }
 };
}
export function roomSnapshot(room) {
 return {
  roomId: room.id, mode: room.mode, teamMode: Boolean(room.teamMode), playerCount: room.playerCount, hostConnected: Boolean(room.host), match: room.match,
  slots: [{ playerId: 0, connected: Boolean(room.host), generation: 0, owner: 'local',team:room.hostTeam??'A' }, ...room.slots.map(slot => ({ playerId: slot.playerId, team:slot.team??(slot.playerId%2?'B':'A'), connected: Boolean(slot.peer || slot.local), generation: slot.generation, owner: slot.computer ? 'computer' : slot.local ? 'local' : slot.peer ? 'remote' : null, ...(slot.computer ? {botLevel:slot.computer} : {}) }))]
 };
}
export function validateSignal(signal, role) {
 requireValue(signal && typeof signal === 'object' && !Array.isArray(signal), 'INVALID_SIGNAL', 'signal must be an object.');
 if (signal.type === 'offer' || signal.type === 'answer') {
  requireValue(signal.type === (role === 'host' ? 'offer' : 'answer'), 'INVALID_SIGNAL_DIRECTION', 'Only the host offers; participants answer.');
  requireValue(typeof signal.sdp === 'string' && signal.sdp.length > 0 && Buffer.byteLength(signal.sdp) <= 32_768, 'INVALID_SIGNAL', 'Invalid SDP.');
  return { type: signal.type, sdp: signal.sdp };
 }
 requireValue(signal.type === 'ice', 'INVALID_SIGNAL', 'Signal type must be offer, answer or ice.');
 if (signal.candidate === null) return { type: 'ice', candidate: null };
 const c = signal.candidate;
 requireValue(c && typeof c === 'object' && !Array.isArray(c) && typeof c.candidate === 'string' && c.candidate.length <= 4096, 'INVALID_SIGNAL', 'Invalid ICE candidate.');
 requireValue(c.sdpMid == null || typeof c.sdpMid === 'string' && c.sdpMid.length <= 256, 'INVALID_SIGNAL', 'Invalid sdpMid.');
 requireValue(c.sdpMLineIndex == null || Number.isInteger(c.sdpMLineIndex) && c.sdpMLineIndex >= 0 && c.sdpMLineIndex <= 255, 'INVALID_SIGNAL', 'Invalid sdpMLineIndex.');
 requireValue(c.usernameFragment == null || typeof c.usernameFragment === 'string' && c.usernameFragment.length <= 256, 'INVALID_SIGNAL', 'Invalid usernameFragment.');
 return { type: 'ice', candidate: { candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null, ...(c.usernameFragment != null ? { usernameFragment: c.usernameFragment } : {}) } };
}
