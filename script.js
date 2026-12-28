const form = document.querySelector('#download-form');
const input = document.querySelector('#video-url');
const pasteButton = document.querySelector('#paste-button');
const submitButton = document.querySelector('#submit-button');
const status = document.querySelector('#status');

function showStatus(text, type = 'info') {
  status.replaceChildren(document.createTextNode(text));
  status.className = `status ${type}`;
  status.hidden = false;
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  submitButton.querySelector('span').textContent = isBusy ? 'Checking link…' : 'Check video';
}

async function checkService() {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    const health = await response.json();
    if (!response.ok || !health.ok) {
      showStatus(health.details || 'The downloader service is not ready. Check its Python and yt-dlp installation.', 'error');
      return false;
    }
    return true;
  } catch {
    showStatus('The download service is not running. Start it with “npm run service”, then reload this page.', 'error');
    return false;
  }
}

pasteButton.addEventListener('click', async () => {
  try {
    input.value = await navigator.clipboard.readText();
    input.focus();
    status.hidden = true;
  } catch {
    showStatus('Clipboard access is unavailable. Paste your link into the field instead.', 'error');
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = input.value.trim();
  if (!url) {
    showStatus('Paste a public video link first.', 'error');
    input.focus();
    return;
  }

  setBusy(true);
  showStatus('Checking the service and video link…');
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 190000);
  try {
    const response = await fetch('/api/info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      showStatus(data.error || 'This video could not be checked. Try a public link.', 'error');
      return;
    }

    showStatus(`Ready to download: ${data.title || 'Public video'}${data.platform ? ` (${data.platform})` : ''}`);
    const downloadUrl = new URL('/api/download', window.location.origin);
    downloadUrl.searchParams.set('url', url);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.textContent = 'Download video';
    link.rel = 'noopener';
    status.append(document.createElement('br'), link);
  } catch (error) {
    if (error && error.name === 'AbortError') {
      showStatus('The platform took too long to respond. Try again later.', 'error');
    } else {
      await checkService();
      if (status.hidden || !status.textContent) {
        showStatus('The downloader could not complete the request. Check that the service is running.', 'error');
      }
    }
  } finally {
    window.clearTimeout(timeout);
    setBusy(false);
  }
});

checkService();
