import { shader } from '/home/claude/eigen/tools/node.mjs'; let bad = 0;
for (const n of process.argv.slice(2)) try { await shader(n); console.log(n, 'ok'); } catch (e) { bad = 1; const d = [e, ...(e.relatedDiagnostics ?? [])]; console.log(n, 'ERROR', e.message, JSON.stringify(e.range ?? {})); }
process.exit(bad);
