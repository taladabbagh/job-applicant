// CLI: run a discovery pass without the UI.  npx tsx scripts/discover.ts [sourceId ...]
import { db, nowIso } from "../src/lib/db";
import { listRuns, runDiscovery } from "../src/lib/discovery";

async function main() {
  const only = process.argv.slice(2);
  const res = db().prepare("INSERT INTO discovery_runs(started_at, status) VALUES(?, 'running')").run(nowIso());
  const id = Number(res.lastInsertRowid);
  await runDiscovery(id, only.length ? only : undefined);
  const run = listRuns(1)[0];
  console.table(run.results.map((r) => ({ source: r.source, fetched: r.fetched, kept: r.kept, new: r.created, updated: r.updated, sec: (r.ms / 1000).toFixed(1), error: r.error?.slice(0, 80) ?? "" })));
  console.log(`created ${run.created}, updated ${run.updated}`);
}
main();
