import { access, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const source=new URL('../build/',import.meta.url);
const destination=new URL('../server/build/',import.meta.url);
// Never remove the previous generated output unless a complete static entry exists.
await access(new URL('index.html',source));
await rm(destination,{recursive:true,force:true});
await cp(source,destination,{recursive:true});
console.log(`Static client copied to ${fileURLToPath(destination)}`);
console.log('Run node index.js inside server/ to serve HTTP, API and WebSocket on port 8100.');
