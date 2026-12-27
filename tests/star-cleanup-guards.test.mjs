import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('stars/bangbang removes dead lepidoptera.js with zero remaining references', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'stars/bangbang/lepidoptera.js')), false);
  const html = fs.readFileSync(path.join(ROOT, 'stars/bangbang/index.html'), 'utf8');
  assert.doesNotMatch(html, /lepidoptera\.js/);
});

test('stars/liaoliao footer link is relative and games.js pauses berry rAF when hidden or off-tab', () => {
  const html = fs.readFileSync(path.join(ROOT, 'stars/liaoliao/index.html'), 'utf8');
  assert.match(html, /<a class="return84" href="\/">/);
  assert.doesNotMatch(html, /class="return84"[^>]*https:\/\/nncm\.top\//);

  const games = fs.readFileSync(path.join(ROOT, 'stars/liaoliao/games.js'), 'utf8');
  assert.match(games, /document\.addEventListener\('visibilitychange',\s*syncLoops\)/);
  assert.match(games, /document\.removeEventListener\('visibilitychange',\s*syncLoops\)/);
  assert.match(games, /function syncBerryLoop\(\)/);
  assert.match(games, /function drawFrame\(ts\)\s*\{\s*rafId = 0;\s*if \(!running \|\| !playing\('berry'\)\) return;/);
  assert.match(games, /if \(running && playing\('berry'\)\) rafId = requestAnimationFrame\(drawFrame\);/);
});
