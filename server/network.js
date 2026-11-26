import { networkInterfaces } from 'node:os';

/** Cache only this server's interface addresses; never retain request/participant addresses. */
export function discoverAddresses(interfaces = networkInterfaces()) {
 const seen = new Set();
 const addresses = [];
 for (const [name, entries] of Object.entries(interfaces)) {
  for (const entry of entries ?? []) {
   const family = entry.family === 4 ? 'IPv4' : entry.family === 6 ? 'IPv6' : entry.family;
   if (entry.internal || !['IPv4', 'IPv6'].includes(family)) continue;
   // Browser URLs cannot portably represent IPv6 link-local zone identifiers.
   if (family === 'IPv6' && (/^fe[89ab]/i.test(entry.address) || entry.address.includes('%'))) continue;
   if (seen.has(entry.address)) continue;
   seen.add(entry.address);
   addresses.push({ interface: name, address: entry.address, family });
  }
 }
 return addresses.sort((a, b) => (a.family === b.family ? a.address.localeCompare(b.address) : a.family === 'IPv4' ? -1 : 1));
}
export function originFor(address, port, protocol = 'http') {
 return `${protocol}://${address.includes(':') ? `[${address}]` : address}:${port}`;
}
export function networkInfo(addresses, port, clientPort) {
 return {
  port, clientPort,
  addresses: addresses.map(entry => ({ ...entry, origin: originFor(entry.address, port), clientOrigin: originFor(entry.address, clientPort), wsUrl: `${originFor(entry.address, port, 'ws')}/ws` })),
  local: { origin: originFor('localhost', port), clientOrigin: originFor('localhost', clientPort), wsUrl: `${originFor('localhost', port, 'ws')}/ws` }
 };
}
export function invitationUrls(network, roomId) {
 return [...new Set([...network.addresses.map(entry=>entry.clientOrigin),...(network.externalAddress?[network.externalAddress]:[])])].map(origin=>`${origin}/?room=${encodeURIComponent(roomId)}`);
}
