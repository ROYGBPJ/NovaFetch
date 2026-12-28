# Contributing to NovaFetch

Thanks for helping improve NovaFetch. Contributions are welcome, including bug fixes, tests, documentation, and usability improvements.

## Before you start

- Search existing issues and pull requests to avoid duplicate work.
- For a substantial change, open an issue first to discuss the approach.
- Keep changes focused and avoid unrelated formatting or refactoring.
- Never commit credentials, cookies, access tokens, personal data, or downloaded media.

## Development setup

Requirements: Node.js 20+, Python 3.11+, and FFmpeg (recommended). Install yt-dlp:

```powershell
python -m pip install --upgrade "yt-dlp[default]"
$env:USE_INSTALLED_YTDLP = "true"
$env:PYTHON = "python"
npm run build
npm test
npm start
```

## Pull request checklist

- [ ] The change has a clear purpose and scope.
- [ ] `npm run build` succeeds.
- [ ] `npm test` succeeds.
- [ ] New behavior has appropriate tests or a clear explanation if it cannot be tested automatically.
- [ ] Documentation is updated when behavior, setup, or configuration changes.
- [ ] No secrets, credentials, cookies, downloaded media, or generated output are included.
- [ ] The pull request explains the change, motivation, and any remaining limitations.

## Code style

- Follow the existing JavaScript style and use modern Node.js APIs.
- Prefer small, readable changes with actionable error messages.
- Validate user-controlled input and keep supported host restrictions intact.
- Do not add tracking, analytics, or external services without prior discussion.

## Platform compatibility

Extractor support depends on yt-dlp and changes on upstream platforms. Do not claim a platform is reliably supported based only on its extractor being listed; describe what was actually tested and include reproducible test details. Never add private or authenticated test links to issues.
