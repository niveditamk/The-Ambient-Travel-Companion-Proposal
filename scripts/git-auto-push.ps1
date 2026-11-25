param(
    [switch]$Once,
    [switch]$Watch,
    [int]$IntervalSeconds = 10,
    [string]$Remote = "origin",
    [string]$Branch = "main"
)

$ErrorActionPreference = "Continue"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $repoRoot

function Invoke-GitSync {
    param([string]$Reason = "Auto-sync")

    # Skip while merge/rebase/cherry-pick is active or lock exists
    if ((Test-Path ".git/index.lock") -or (Test-Path ".git/MERGE_HEAD") -or (Test-Path ".git/rebase-merge")) {
        return
    }

    $status = git status --porcelain 2>$null
    if ($status) {
        git add -A | Out-Null
        git diff --cached --quiet 2>$null
        if ($LASTEXITCODE -ne 0) {
            $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            $msg = "$Reason ($ts)"
            Write-Host "[$ts] Committing changes..."
            git -c core.hooksPath=__disabled__ commit -m $msg | Out-Null
        }
    }

    # Check if local branch has unpushed commits or remote branch does not exist yet
    $hasRemoteBranch = git ls-remote --heads $Remote $Branch 2>$null
    $ahead = $null
    if ($hasRemoteBranch) {
        $ahead = git rev-list --count "$Remote/$Branch..HEAD" 2>$null
    }

    if ((-not $hasRemoteBranch) -or ([int]$ahead -gt 0)) {
        $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Write-Host "[$ts] Pushing $Branch -> $Remote..."
        git push -u $Remote $Branch
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[$ts] GitHub push succeeded ($Remote/$Branch)."
        } else {
            Write-Warning "[$ts] GitHub push failed (will retry on next change)."
        }
    }
}

if ($Watch) {
    $createdNew = $false
    $mutex = New-Object System.Threading.Mutex($true, "Local\ATC_GitAutoPush_Watcher", [ref]$createdNew)
    if (-not $createdNew) {
        Write-Host "GitHub auto-push watcher is already running."
        exit 0
    }
    try {
        Write-Host "GitHub auto-push watcher started for $repoRoot ($Remote/$Branch, poll=${IntervalSeconds}s)."
        $lastSnapshot = ""
        while ($true) {
            $snapshot = (git status --porcelain 2>$null) -join "`n"
            if ($snapshot) {
                if ($snapshot -eq $lastSnapshot) {
                    # Idle for one poll cycle after edits -> safe to commit & push
                    Invoke-GitSync -Reason "Auto-sync code update"
                    $lastSnapshot = ""
                } else {
                    $lastSnapshot = $snapshot
                }
            } else {
                # Also push any manually created local commits not yet pushed
                $hasRemoteBranch = git ls-remote --heads $Remote $Branch 2>$null
                if ($hasRemoteBranch) {
                    $ahead = git rev-list --count "$Remote/$Branch..HEAD" 2>$null
                    if ([int]$ahead -gt 0) {
                        Invoke-GitSync -Reason "Auto-sync local commit"
                    }
                }
                $lastSnapshot = ""
            }
            Start-Sleep -Seconds $IntervalSeconds
        }
    } finally {
        try { $mutex.ReleaseMutex() } catch {}
        $mutex.Dispose()
    }
} else {
    Invoke-GitSync -Reason "Workspace sync"
}
