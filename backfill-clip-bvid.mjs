// 一次性/幂等回填脚本：为历史手动投稿的 B站切片从 URL 提取标准 BV 号写入 clips.bvid
// 用法：
//   node backfill-clip-bvid.mjs --dry-run
//   node backfill-clip-bvid.mjs
import { createDbPool, initPgSchema } from './db.mjs';
import { extractBvidFromUrl } from './bili-sync.mjs';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');

async function main() {
  const db = createDbPool({ max: 2 });
  try {
    await initPgSchema(db, { skipHeavyIndexes: true });
    const rows = await db.qAll(
      "SELECT id, star_slug, url, source FROM clips WHERE (bvid IS NULL OR bvid = '') AND url <> '' ORDER BY id ASC"
    );
    let matched = 0;
    let updated = 0;
    let skipped = 0;
    for (const r of rows) {
      const bvid = extractBvidFromUrl(r.url);
      if (!bvid) {
        skipped++;
        continue;
      }
      matched++;
      if (!dryRun) {
        await db.qRun('UPDATE clips SET bvid = ? WHERE id = ? AND (bvid IS NULL OR bvid = \'\')', bvid, r.id);
        updated++;
      }
    }
    console.log(
      JSON.stringify({
        ok: true,
        dry_run: dryRun,
        scanned: rows.length,
        matched,
        updated,
        skipped,
      }, null, 2)
    );
  } finally {
    await db.pool.end();
  }
}

main().catch((err) => {
  console.error('[backfill-clip-bvid] failed:', err && err.message ? err.message : err);
  process.exit(1);
});
