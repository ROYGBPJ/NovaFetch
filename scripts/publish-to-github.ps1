$ErrorActionPreference = 'Stop'
$RepositoryUrl = 'https://github.com/ROYGBPJ/NovaFetch.git'

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'Git is not installed or not on PATH. Install Git for Windows, reopen PowerShell, and try again.'
}

if (-not (Test-Path '.git')) {
    git init
    if ($LASTEXITCODE -ne 0) { throw 'git init failed.' }
}

git branch -M main
if ($LASTEXITCODE -ne 0) { throw 'Could not set the current branch to main.' }

$ExistingRemote = git remote get-url origin 2>$null
if ($LASTEXITCODE -eq 0) {
    if ($ExistingRemote.Trim() -ne $RepositoryUrl) {
        throw "The existing origin points to '$ExistingRemote', not '$RepositoryUrl'. Fix the remote manually before continuing."
    }
} else {
    git remote add origin $RepositoryUrl
    if ($LASTEXITCODE -ne 0) { throw 'Could not add the origin remote.' }
}

git add -A
if ($LASTEXITCODE -ne 0) { throw 'git add failed.' }

$Staged = git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Host 'No new changes to commit. Continuing with push.'
} elseif ($LASTEXITCODE -eq 1) {
    git commit -m 'Publish NovaFetch source and project setup'
    if ($LASTEXITCODE -ne 0) { throw 'Commit failed. Check your Git name/email configuration.' }
} else {
    throw 'Could not inspect staged changes.'
}

git push -u origin main
if ($LASTEXITCODE -ne 0) {
    throw 'Push failed. Sign in to GitHub when prompted, then rerun this script.'
}

Write-Host 'NovaFetch has been pushed to https://github.com/ROYGBPJ/NovaFetch'
