import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 4178;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore'
});

try {
  let pageResponse;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Service exited with code ${server.exitCode}`);
    try {
      pageResponse = await fetch(base);
      break;
    } catch {
      await delay(250);
    }
  }
  assert.ok(pageResponse, 'Service should start and serve the page');
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /Video downloader/);

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200, 'Health endpoint should confirm Python and yt-dlp are available');
  const healthData = await health.json();
  assert.equal(healthData.ok, true);
  assert.ok(healthData.python);
  assert.ok(healthData.ytDlp);
  assert.deepEqual(healthData.platformExtractors, { YouTube: true, TikTok: true, Instagram: true, Facebook: true });
  assert.equal(typeof healthData.youtubeJavaScriptRuntime, 'boolean');
  assert.deepEqual(healthData.platforms, ['YouTube', 'TikTok', 'Instagram', 'Facebook']);

  const malformed = await fetch(`${base}/api/info`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json'
  });
  assert.equal(malformed.status, 400);

  const unsupported = await fetch(`${base}/api/info`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/video' })
  });
  assert.equal(unsupported.status, 400, 'Service should reject non-supported hosts');


  console.log(`Service checks passed. Python ${healthData.python}; yt-dlp ${healthData.ytDlp}; Node ${healthData.node}.`);
} finally {
  server.kill();
}
