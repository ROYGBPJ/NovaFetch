import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, 'dist');
const tempRoot = path.join(here, '.downloads');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const bundledPythonPath = process.env.USE_INSTALLED_YTDLP === 'true' ? [] : [path.join(here, 'python-packages')];
const env = { ...process.env, PYTHONPATH: [...bundledPythonPath, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter) };
const extractorTimeoutMs = Math.max(30000, Number(process.env.YTDLP_TIMEOUT_MS || 180000));
const allowedDomains = ['youtube.com', 'youtu.be', 'tiktok.com', 'instagram.com', 'facebook.com', 'fb.watch'];

function validateUrl(value) {
  let url;
  try { url = new URL(typeof value === 'string' ? value.trim() : ''); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const hostname = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (!allowedDomains.some(domain => hostname === domain || hostname.endsWith(`.${domain}`))) return null;
  return url;
}

function commandVersion(command, args) {
  const result = spawnSync(command, args, { env, encoding: 'utf8', timeout: 10000, windowsHide: true });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout || result.stderr}`.trim().split(/\r?\n/)[0] || null;
}

let diagnosticsCache = { checkedAt: 0, value: null };

function diagnostics() {
  if (diagnosticsCache.value && Date.now() - diagnosticsCache.checkedAt < 15000) return diagnosticsCache.value;
  const pythonVersion = commandVersion(python, ['--version']);
  const ytDlpCheck = spawnSync(python, ['-c', 'import yt_dlp; print(yt_dlp.version.__version__)'], {
    env, encoding: 'utf8', timeout: 15000, windowsHide: true
  });
  const ytDlpVersion = ytDlpCheck.status === 0 ? ytDlpCheck.stdout.trim() : null;
  const extractorCheck = ytDlpVersion ? spawnSync(python, ['-m', 'yt_dlp', '--list-extractors'], { env, encoding: 'utf8', timeout: 20000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }) : null;
  const extractorText = extractorCheck?.status === 0 ? extractorCheck.stdout : '';
  const platformExtractors = { YouTube: /Youtube/i.test(extractorText), TikTok: /TikTok/i.test(extractorText), Instagram: /Instagram/i.test(extractorText), Facebook: /Facebook/i.test(extractorText) };
  const missingExtractors = Object.entries(platformExtractors).filter(([, available]) => !available).map(([name]) => name);
  const nodeVersion = commandVersion(process.execPath, ['--version']);
  const nodeMajor = Number((nodeVersion || '').replace(/^v/, '').split('.')[0]);
  const jsRuntimeReady = Number.isFinite(nodeMajor) && nodeMajor >= 20;
  const value = {
    ok: Boolean(pythonVersion && ytDlpVersion && extractorCheck?.status === 0 && missingExtractors.length === 0),
    platforms: ['YouTube', 'TikTok', 'Instagram', 'Facebook'],
    platformExtractors,
    python: pythonVersion,
    ytDlp: ytDlpVersion,
    node: nodeVersion,
    youtubeJavaScriptRuntime: jsRuntimeReady,
    warning: !jsRuntimeReady ? 'Node.js 20 or newer is needed for the most reliable YouTube JavaScript challenge support.' : null,
    details: !pythonVersion
      ? 'Python was not found. Install Python 3.11 or newer and ensure it is on PATH, or set PYTHON to its executable.'
      : !ytDlpVersion
        ? `yt-dlp could not load with this Python. ${String(ytDlpCheck.stderr || ytDlpCheck.error || 'Check the bundled python-packages folder.').trim().split(/\r?\n/).slice(-2).join(' ')}`
        : extractorCheck?.status !== 0 || missingExtractors.length
          ? `The installed yt-dlp build is missing extractors: ${missingExtractors.join(', ') || 'extractor listing failed'}. Update yt-dlp.`
          : 'Downloader dependencies and all four platform extractors are available.'
  };
  diagnosticsCache = { checkedAt: Date.now(), value };
  return value;
}

function buildExtractorArgs(args) {
  const common = [
    '--socket-timeout', '30',
    '--retries', '3',
    '--extractor-retries', '3',
    '--fragment-retries', '5',
    '--retry-sleep', '1:3:10',
    '--js-runtimes', 'node',
    '--remote-components', 'ejs:github',
    ...args
  ];
  return common;
}

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ['-m', 'yt_dlp', ...buildExtractorArgs(args)], {
      env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error('The platform took too long to respond. Try again later.'));
    }, extractorTimeoutMs);
    child.stdout.on('data', chunk => {
      if (stdout.length < 10 * 1024 * 1024) stdout += chunk;
    });
    child.stderr.on('data', chunk => {
      if (stderr.length < 1024 * 1024) stderr += chunk;
    });
    child.on('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Could not start yt-dlp: ${error.message}`));
    });
    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(' ') || `yt-dlp exited with code ${code}`));
    });
  });
}

function friendlyError(error) {
  const message = String(error?.message || error || 'Unknown extraction error');
  const lower = message.toLowerCase();
  if (lower.includes('sign in') || lower.includes('login') || lower.includes('cookies') || lower.includes('private')) {
    return 'This post requires sign-in or is private. This downloader only supports publicly accessible videos.';
  }
  if (lower.includes('unsupported url') || lower.includes('no suitable extractor')) {
    return 'That link is not a supported video page. Copy the direct public post URL and try again.';
  }
  if (lower.includes('javascript') || lower.includes('challenge') || lower.includes('ejs')) {
    return 'The platform changed its video verification. Check that Node.js 20+ is installed and try again; yt-dlp may also need an update.';
  }
  if (lower.includes('geo') || lower.includes('country')) {
    return 'This video is restricted in this region and cannot be retrieved by the service.';
  }
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'The platform is temporarily rate-limiting requests. Wait a few minutes and try again.';
  }
  return message.length > 360 ? `${message.slice(0, 357)}...` : message;
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 20000) throw new Error('Request is too large');
  }
  return JSON.parse(body || '{}');
}

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm',
  '.mkv': 'video/x-matroska', '.mov': 'video/quicktime'
};

async function serveFile(response, file) {
  try {
    const details = await stat(file);
    if (!details.isFile()) return false;
    response.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    createReadStream(file).pipe(response);
    return true;
  } catch { return false; }
}

const server = http.createServer(async (request, response) => {
  try {
    const incoming = new URL(request.url, `http://${request.headers.host || host}`);

    if (incoming.pathname === '/api/health' && request.method === 'GET') {
      const health = diagnostics();
      response.writeHead(health.ok ? 200 : 503, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'
      });
      response.end(JSON.stringify(health));
      return;
    }

    if (incoming.pathname === '/api/info' && request.method === 'POST') {
      let body;
      try { body = await readJson(request); }
      catch {
        response.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Send a valid JSON request containing a public video URL.' }));
        return;
      }
      const url = validateUrl(body.url);
      if (!url) {
        response.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'Use a public YouTube, TikTok, Instagram, or Facebook video URL.' }));
        return;
      }
      const health = diagnostics();
      if (!health.ok) {
        response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: health.details }));
        return;
      }
      try {
        const output = await runYtDlp(['--dump-single-json', '--no-playlist', '--no-warnings', '--skip-download', url.toString()]);
        const info = JSON.parse(output.trim());
        if (info.availability && !['public', 'unlisted'].includes(info.availability)) throw new Error('This media is not publicly available');
        if (info.is_live) throw new Error('Live streams are not supported');
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify({
          title: info.title || 'Public video',
          platform: info.extractor_key || info.extractor || 'Supported platform',
          duration: Number.isFinite(info.duration) ? info.duration : null
        }));
      } catch (error) {
        response.writeHead(422, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: friendlyError(error) }));
      }
      return;
    }

    if (incoming.pathname === '/api/download' && request.method === 'GET') {
      const url = validateUrl(incoming.searchParams.get('url'));
      if (!url) {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Invalid or unsupported URL');
        return;
      }
      const health = diagnostics();
      if (!health.ok) {
        response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end(health.details);
        return;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const outputDir = path.join(tempRoot, id);
      await mkdir(outputDir, { recursive: true });
      try {
        await runYtDlp([
          '--no-playlist', '--no-warnings', '--restrict-filenames',
          '--format', 'best[ext=mp4]/best',
          '--output', path.join(outputDir, '%(title).120s [%(id)s].%(ext)s'),
          url.toString()
        ]);
        const files = (await readdir(outputDir)).filter(name =>
          !name.endsWith('.part') && !name.endsWith('.ytdl') && !name.endsWith('.json')
        );
        if (!files.length) throw new Error('yt-dlp completed without creating a video file.');
        const file = path.join(outputDir, files[0]);
        const info = await stat(file);
        if (!info.isFile() || info.size === 0) throw new Error('The downloaded video file is empty.');
        const filename = path.basename(file).replace(/[^a-zA-Z0-9._ ()-]/g, '_');
        response.writeHead(200, {
          'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': info.size,
          'Cache-Control': 'no-store'
        });
        const stream = createReadStream(file);
        stream.on('error', () => response.destroy());
        response.on('close', () => rm(outputDir, { recursive: true, force: true }).catch(() => {}));
        stream.pipe(response);
      } catch (error) {
        await rm(outputDir, { recursive: true, force: true }).catch(() => {});
        if (!response.headersSent) {
          response.writeHead(422, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end(friendlyError(error));
        }
      }
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405); response.end(); return;
    }
    const requested = incoming.pathname === '/' ? '/index.html' : incoming.pathname;
    const relative = requested.replace(/^\/+/, '').split('/').join(path.sep);
    const file = path.resolve(dist, relative);
    if (file !== dist && !file.startsWith(dist + path.sep)) { response.writeHead(403); response.end(); return; }
    if (await serveFile(response, file)) return;
    if (await serveFile(response, path.join(dist, 'index.html'))) return;
    response.writeHead(404); response.end('Not found');
  } catch {
    if (!response.headersSent) {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Internal service error');
    }
  }
});

server.listen(port, host, () => {
  console.log(`NovaFetch running at http://${host}:${port}`);
  const health = diagnostics();
  console.log(`Python: ${health.python || 'not found'} | yt-dlp: ${health.ytDlp || 'not available'} | Node: ${health.node || 'not found'}`);
});
