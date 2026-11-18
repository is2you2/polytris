import { fileURLToPath } from 'node:url';
import { createPolytrisServer } from './app.js';

function portValue(value, name) {
 const port = Number(value);
 if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`${name} must be a port between 0 and 65535.`);
 return port;
}
const staticDir = fileURLToPath(new URL('./build', import.meta.url));
const development = process.argv.includes('--dev');
const port = portValue(process.env.POLYTRIS_PORT ?? (development ? 8101 : 8100), 'POLYTRIS_PORT');
const clientPort = process.env.POLYTRIS_CLIENT_PORT !== undefined
 ? portValue(process.env.POLYTRIS_CLIENT_PORT, 'POLYTRIS_CLIENT_PORT')
 : development ? 8100 : undefined;
const server = createPolytrisServer({ staticDir, clientPort, rtcSettingsPath: fileURLToPath(new URL('./data/rtc-settings.json', import.meta.url)) });
try {
 const info = await server.start({ port, host: process.env.POLYTRIS_HOST ?? '0.0.0.0' });
 console.log(`Polytris server: ${info.local.origin}`);
 console.log(`Client: ${info.local.clientOrigin}`);
 for (const address of info.addresses) console.log(`LAN (${address.interface}): ${address.clientOrigin} · WS ${address.wsUrl}`);
 if (!info.addresses.length) console.log('No usable LAN address found. Local testing is still available.');
} catch (error) {
 console.error(`Polytris server could not start: ${error.message}`);
 process.exitCode = 1;
}
let closing = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
 if (closing) return;
 closing = true;
 await server.stop();
});
