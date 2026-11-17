import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { benchmarkBots } from './bot-benchmark-fixtures.mjs';
const report={runtime:process.version,cpu:cpus()[0]?.model,caseDescription:'7 tile counts × 3 pile heights × 3 shapes × 2 repeats; deterministic fixtures, warm JIT',results:benchmarkBots()};
writeFileSync(new URL('../docs/bot-benchmark-node.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
for(const row of report.results)console.log(`${row.level}: median ${row.medianMs.toFixed(2)} ms / p95 ${row.p95Ms.toFixed(2)} ms / max ${row.maxMs.toFixed(2)} ms / no plan ${row.noPlan} / truncated ${row.truncated}`);
