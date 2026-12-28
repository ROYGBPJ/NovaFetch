# NovaFetch

**One link. Your video. Ready to go.**

NovaFetch is an open-source web video downloader with a Node.js service powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp). It accepts public video links from YouTube, TikTok, Instagram, and Facebook when the current platform extractors support them.

Only download videos you own or have permission to save. Respect copyright, creator rights, platform terms, and applicable laws. Do not use NovaFetch to bypass access controls or creator restrictions.

## Requirements

- Node.js 20 or newer (Node.js 22 recommended).
- Python 3.11 or newer.
- yt-dlp with its default dependencies: `python -m pip install 'yt-dlp[default]'`.
- FFmpeg recommended for media format handling.

## Run locally

From the repository root, install yt-dlp and run the app. On Windows PowerShell:

```powershell
python -m pip install --upgrade 'yt-dlp[default]'
$env:USE_INSTALLED_YTDLP = 'true'
$env:PYTHON = 'python'
npm run build
npm test
npm start
```

On macOS/Linux, use the equivalent environment variables:

```bash
python3 -m pip install --upgrade 'yt-dlp[default]'
export USE_INSTALLED_YTDLP=true
export PYTHON=python3
npm run build
npm test
npm start
```

Open `http://127.0.0.1:4173`. The health endpoint is `http://127.0.0.1:4173/api/health`. The service binds to `127.0.0.1` locally by default; set `HOST=0.0.0.0` when running inside a container.

## Deploy free on Render

The repository includes a `Dockerfile` and `render.yaml` Blueprint. The Docker image installs Node.js 22, Python, FFmpeg, and yt-dlp, builds the frontend, runs the service tests, and starts the Node.js server.

1. Push this repository to GitHub.
2. Sign in to [Render](https://render.com/).
3. Select **New → Blueprint**, connect GitHub, and choose this repository.
4. Review the detected `render.yaml` and apply the Blueprint.
5. After deployment, open `https://YOUR-SERVICE.onrender.com/api/health`. A healthy response reports Python, yt-dlp, Node.js, and availability of the four platform extractors.

The configured Render service name is `novafetch-video-downloader`. If that name is already taken, change `name` in `render.yaml` before applying the Blueprint. Render's free services may sleep after inactivity and have finite CPU, memory, and bandwidth. Their local filesystem is ephemeral; NovaFetch stores downloads temporarily and streams them to the requester, so it does not provide permanent file storage. Large downloads or concurrent requests may fail on a free instance. Check Render's current free-tier limits before deployment.

## Automated checks

GitHub Actions runs the build and service tests on pushes and pull requests targeting `main`. The workflow installs Node.js and Python, then installs yt-dlp from PyPI.

Run the same checks locally with `npm run build` and `npm test` after installing yt-dlp as shown above.

## Supported platforms and limitations

- Public video URLs from YouTube, TikTok, Instagram, and Facebook, when supported by the current yt-dlp extractors.
- Private, login-only, age-restricted, region-blocked, live, and DRM-protected content may not be available.
- Platform extraction behavior changes frequently. Keep yt-dlp updated and inspect Render logs if a platform stops working.
- Do not put cookies, login credentials, or personal account tokens into this public service.

## Contributing

Bug reports, documentation improvements, and code contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request. By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please do not report security vulnerabilities in public issues. See [SECURITY.md](SECURITY.md) for the responsible disclosure process.

## License and independence

NovaFetch is released under the MIT License; see [LICENSE](LICENSE). It is an independent community project and is not affiliated with, endorsed by, or sponsored by YouTube, TikTok, Instagram, Facebook, or Meta. Platform names are used only to identify compatibility.
