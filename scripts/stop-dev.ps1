$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$xamppRoot = 'C:\xampp'
$apache = Join-Path $xamppRoot 'apache\bin\httpd.exe'
$apacheConfig = Join-Path $xamppRoot 'apache\conf\httpd.conf'
$apachePidFile = Join-Path $xamppRoot 'apache\logs\httpd.pid'
$stateDirectory = Join-Path $projectRoot 'logs\dev-environment'
$statePath = Join-Path $stateDirectory 'processes.json'
$apacheLocalConfig = Join-Path $stateDirectory 'apache-local.conf'

if (-not (Test-Path $statePath)) {
    Write-Output 'No services started by this VS Code setup are recorded. No process was stopped.'
    exit 0
}

try {
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
} catch {
    throw "The local service state file is invalid. Inspect '$statePath'; no processes were stopped."
}

function Get-ProcessById {
    param([int]$Id)

    return Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $Id) -ErrorAction SilentlyContinue
}

function Wait-ForProcessExit {
    param([int]$Id)

    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($null -eq (Get-ProcessById $Id)) { return $true }
        Start-Sleep -Milliseconds 300
    }
    return $null -eq (Get-ProcessById $Id)
}

$remainingFrontend = $null
$remainingBackend = $null

if ($null -ne $state.frontend) {
    $frontendProcess = Get-ProcessById ([int]$state.frontend.pid)
    if ($null -eq $frontendProcess) {
        Write-Output 'The recorded frontend process has already exited.'
    } elseif ($frontendProcess.ExecutablePath -ne [string]$state.frontend.executable -or
        $frontendProcess.CommandLine -notlike '*http.server 8000*' -or
        $frontendProcess.CommandLine -notlike ('*{0}*' -f (Join-Path $projectRoot 'frontend'))) {
        Write-Warning ('PID {0} no longer matches the recorded frontend identity; it was not stopped.' -f $state.frontend.pid)
        $remainingFrontend = $state.frontend
    } else {
        Stop-Process -Id ([int]$state.frontend.pid)
        if (Wait-ForProcessExit ([int]$state.frontend.pid)) {
            Write-Output 'Stopped the frontend Python process started by this setup.'
        } else {
            Write-Warning ('Frontend PID {0} did not exit; it remains recorded.' -f $state.frontend.pid)
            $remainingFrontend = $state.frontend
        }
    }
}

if ($null -ne $state.backend) {
    $backendPid = [int]$state.backend.pid
    $backendProcess = Get-ProcessById $backendPid
    $recordedConfig = [string]$state.backend.config
    if ($null -eq $backendProcess) {
        Write-Output 'The recorded Apache process has already exited.'
    } elseif ($backendProcess.ExecutablePath -ne $apache -or
        $backendProcess.CommandLine -notlike ('*{0}*' -f $recordedConfig) -or
        -not (Test-Path $apachePidFile) -or
        (Get-Content -LiteralPath $apachePidFile -Raw).Trim() -ne [string]$backendPid) {
        Write-Warning ('PID {0} no longer matches the recorded Apache identity/PID file; it was not stopped.' -f $backendPid)
        $remainingBackend = $state.backend
    } else {
        $previousErrorAction = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            $shutdownOutput = & $apache -f $apacheConfig -C "Include '$recordedConfig'" -k shutdown 2>&1
            $shutdownCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $previousErrorAction
        }
        $shutdownOutput | ForEach-Object { Write-Output ('Apache: {0}' -f $_) }
        if ($shutdownCode -eq 0 -and (Wait-ForProcessExit $backendPid)) {
            Write-Output 'Gracefully stopped the Apache process started by this setup.'
        } else {
            Write-Warning ('Apache PID {0} did not shut down cleanly; it remains recorded for a safe retry.' -f $backendPid)
            $remainingBackend = $state.backend
        }
    }
}

if ($null -eq $remainingFrontend -and $null -eq $remainingBackend) {
    Remove-Item -LiteralPath $statePath -Force
    Write-Output 'Local development services started by this setup are stopped.'
} else {
    $updatedState = [pscustomobject]@{
        frontend = $remainingFrontend
        backend = $remainingBackend
    }
    $updatedState | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding ASCII
}
