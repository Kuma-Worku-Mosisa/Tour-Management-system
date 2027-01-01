param(
    [ValidateSet('frontend', 'backend', 'full')]
    [string]$Service = 'full'
)

$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$frontendRoot = Join-Path $projectRoot 'frontend'
$xamppRoot = 'C:\xampp'
$apache = Join-Path $xamppRoot 'apache\bin\httpd.exe'
$apacheConfig = Join-Path $xamppRoot 'apache\conf\httpd.conf'
$apachePidFile = Join-Path $xamppRoot 'apache\logs\httpd.pid'
$php = Join-Path $xamppRoot 'php\php.exe'
$stateDirectory = Join-Path $projectRoot 'logs\dev-environment'
$statePath = Join-Path $stateDirectory 'processes.json'
$apacheLocalConfig = Join-Path $stateDirectory 'apache-local.conf'
$frontendPort = 8000
$corsOrigins = 'http://localhost,http://127.0.0.1,http://localhost:8000,http://10.250.220.51'

New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null

$state = [pscustomobject]@{
    frontend = $null
    backend = $null
}
if (Test-Path $statePath) {
    try {
        $savedState = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        if ($null -ne $savedState.frontend) { $state.frontend = $savedState.frontend }
        if ($null -ne $savedState.backend) { $state.backend = $savedState.backend }
    } catch {
        throw "The local service state file is invalid. Inspect '$statePath' before starting services."
    }
}

function Save-State {
    $state | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding ASCII
}

function Get-ProcessById {
    param([int]$Id)

    return Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $Id) -ErrorAction SilentlyContinue
}

function Test-TrackedFrontend {
    if ($null -eq $state.frontend) { return $false }
    $process = Get-ProcessById ([int]$state.frontend.pid)
    return $null -ne $process -and
        $process.ExecutablePath -eq [string]$state.frontend.executable -and
        $process.CommandLine -like '*http.server 8000*' -and
        $process.CommandLine -like ('*{0}*' -f $frontendRoot)
}

function Test-TrackedBackend {
    if ($null -eq $state.backend) { return $false }
    $process = Get-ProcessById ([int]$state.backend.pid)
    return $null -ne $process -and
        $process.ExecutablePath -eq $apache -and
        $process.CommandLine -like ('*{0}*' -f $apacheLocalConfig) -and
        (Test-Path $apachePidFile) -and
        (Get-Content -LiteralPath $apachePidFile -Raw).Trim() -eq [string]$state.backend.pid
}

function Get-PortListeners {
    param([int]$Port)

    return @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Assert-PortAvailable {
    param([int]$Port)

    $listeners = Get-PortListeners $Port
    if ($listeners.Count -eq 0) { return }

    $details = foreach ($processId in ($listeners.OwningProcess | Sort-Object -Unique)) {
        $process = Get-ProcessById ([int]$processId)
        $name = if ($null -ne $process) { $process.Name } else { 'unknown process' }
        '{0} (PID {1})' -f $name, $processId
    }
    throw ('TCP/{0} is already occupied by {1}. Nothing was stopped; stop the intended service yourself or choose another approved port.' -f $Port, ($details -join ', '))
}

function Get-PythonExecutable {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if ($null -eq $pythonCommand) {
        throw 'Python was not found. Install Python and make the python command available in the VS Code PATH.'
    }
    $pythonPath = & $pythonCommand.Source -c 'import sys; print(sys.executable)' 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $pythonPath) {
        throw 'Python is installed but its interpreter could not be resolved. Check the Python installation and PATH.'
    }
    $resolvedPath = ($pythonPath | Select-Object -Last 1).Trim()
    if (-not (Test-Path $resolvedPath)) {
        throw ('Python resolved to a missing executable: {0}' -f $resolvedPath)
    }
    return $resolvedPath
}

function Test-RequiredApacheConfiguration {
    if (-not (Test-Path $apache) -or -not (Test-Path $apacheConfig)) {
        throw 'XAMPP Apache was not found at C:\xampp. Install XAMPP there or update the XAMPP paths in scripts/start-dev.ps1.'
    }
    if (-not (Test-Path $php)) {
        throw 'XAMPP PHP was not found at C:\xampp\php\php.exe.'
    }
    $phpModules = @(& $php -m 2>$null | ForEach-Object { $_.Trim().ToLowerInvariant() })
    if ($LASTEXITCODE -ne 0 -or $phpModules -notcontains 'pdo_mysql') {
        throw 'XAMPP PHP is missing pdo_mysql. Enable it in C:\xampp\php\php.ini and restart Apache.'
    }

    $apacheLocalConfigText = @"
    RedirectMatch 404 ^/webservice_TourMngmt_project/(?!backend/public(?:/|$))
Alias "/webservice_TourMngmt_project/backend/public/" "$(($frontendRoot -replace '[\\/]frontend$', '') -replace '\\','/')/backend/public/"
<Directory "$(($frontendRoot -replace '[\\/]frontend$', '') -replace '\\','/')">
    Require all denied
</Directory>
<Directory "$(($frontendRoot -replace '[\\/]frontend$', '') -replace '\\','/')/backend/public">
    Options FollowSymLinks
    AllowOverride All
    Require local
    SetEnv CORS_ALLOWED_ORIGINS "$corsOrigins"
</Directory>
"@
    Set-Content -LiteralPath $apacheLocalConfig -Value $apacheLocalConfigText -Encoding ASCII

    $previousErrorAction = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $syntaxOutput = & $apache -f $apacheConfig -C "Include '$apacheLocalConfig'" -t 2>&1
        $syntaxCode = $LASTEXITCODE
        $modules = & $apache -f $apacheConfig -C "Include '$apacheLocalConfig'" -M 2>&1
        $moduleCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousErrorAction
    }
    $syntaxOutput | ForEach-Object { Write-Output ('Apache: {0}' -f $_) }
    if ($syntaxCode -ne 0) {
        throw 'XAMPP Apache configuration validation failed. Review the Apache output above.'
    }
    if ($moduleCode -ne 0 -or ($modules -join "`n") -notmatch 'rewrite_module' -or ($modules -join "`n") -notmatch 'php_module') {
        throw 'XAMPP Apache must load both mod_rewrite and the XAMPP PHP module.'
    }
}

function Start-Frontend {
    if (Test-TrackedFrontend) {
        Write-Output ('Frontend is already running under this setup at http://localhost:{0}' -f $frontendPort)
        return
    }
    $state.frontend = $null
    Assert-PortAvailable $frontendPort

    $python = Get-PythonExecutable
    $stdout = Join-Path $stateDirectory 'frontend.stdout.log'
    $stderr = Join-Path $stateDirectory 'frontend.stderr.log'
    $arguments = '-m http.server {0} --bind 127.0.0.1 --directory "{1}"' -f $frontendPort, $frontendRoot
    $process = Start-Process -FilePath $python -ArgumentList $arguments -WorkingDirectory $projectRoot -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    $ready = $false
    $frontendProcess = $null
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        Start-Sleep -Milliseconds 300
        foreach ($listener in (Get-PortListeners $frontendPort)) {
            $candidate = Get-ProcessById ([int]$listener.OwningProcess)
            if ($null -ne $candidate -and
                $candidate.ExecutablePath -and
                $candidate.CommandLine -like '*http.server 8000*' -and
                $candidate.CommandLine -like ('*{0}*' -f $frontendRoot)) {
                $frontendProcess = $candidate
                $ready = $true
                break
            }
        }
        if ($ready) { break }
    }
    if (-not $ready) {
        $failedProcess = Get-ProcessById $process.Id
        if ($null -ne $failedProcess -and
            $failedProcess.CommandLine -like '*http.server 8000*' -and
            $failedProcess.CommandLine -like ('*{0}*' -f $frontendRoot)) {
            Stop-Process -Id $process.Id
        }
        $detail = if (Test-Path $stderr) { (Get-Content $stderr -Tail 8) -join ' ' } else { 'No server output was captured.' }
        throw ('Python frontend did not bind TCP/{0}. {1}' -f $frontendPort, $detail)
    }

    $state.frontend = [pscustomobject]@{
        pid = $frontendProcess.ProcessId
        executable = $frontendProcess.ExecutablePath
        startedAt = (Get-Date).ToString('o')
    }
    Save-State
    Write-Output ('Frontend started: http://localhost:{0}' -f $frontendPort)
}

function Start-Backend {
    if (Test-TrackedBackend) {
        Write-Output ('Apache backend is already running under this setup: http://localhost/webservice_TourMngmt_project/backend/public')
        return
    }
    $state.backend = $null
    foreach ($port in @(80, 443)) { Assert-PortAvailable $port }
    if (Test-Path $apachePidFile) {
        throw ('Apache PID file already exists at {0}. The task will not remove it or stop the process it may identify.' -f $apachePidFile)
    }

    $stdout = Join-Path $stateDirectory 'apache.stdout.log'
    $stderr = Join-Path $stateDirectory 'apache.stderr.log'
    $arguments = '-f "{0}" -C "Include ''{1}''"' -f $apacheConfig, $apacheLocalConfig
    $previousCorsOrigins = $env:CORS_ALLOWED_ORIGINS
    try {
        $env:CORS_ALLOWED_ORIGINS = $corsOrigins
        $process = Start-Process -FilePath $apache -ArgumentList $arguments -WorkingDirectory (Join-Path $xamppRoot 'apache') -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    } finally {
        if ($null -eq $previousCorsOrigins) {
            Remove-Item Env:CORS_ALLOWED_ORIGINS -ErrorAction SilentlyContinue
        } else {
            $env:CORS_ALLOWED_ORIGINS = $previousCorsOrigins
        }
    }

    $ready = $false
    for ($attempt = 0; $attempt -lt 50; $attempt++) {
        Start-Sleep -Milliseconds 300
        $current = Get-ProcessById $process.Id
        if ($null -eq $current -or $current.ExecutablePath -ne $apache) { break }
        if ((Get-PortListeners 80).Count -gt 0 -and (Get-PortListeners 443).Count -gt 0 -and (Test-Path $apachePidFile)) {
            $pidText = (Get-Content -LiteralPath $apachePidFile -Raw).Trim()
            if ($pidText -eq [string]$process.Id) { $ready = $true; break }
        }
    }
    if (-not $ready) {
        $failedProcess = Get-ProcessById $process.Id
        if ($null -ne $failedProcess -and
            $failedProcess.ExecutablePath -eq $apache -and
            $failedProcess.CommandLine -like ('*{0}*' -f $apacheLocalConfig) -and
            (Test-Path $apachePidFile) -and
            (Get-Content -LiteralPath $apachePidFile -Raw).Trim() -eq [string]$process.Id) {
            $previousErrorAction = $ErrorActionPreference
            try {
                $ErrorActionPreference = 'Continue'
                & $apache -f $apacheConfig -C "Include '$apacheLocalConfig'" -k shutdown 2>&1 | Out-Null
            } finally {
                $ErrorActionPreference = $previousErrorAction
            }
        }
        $detail = if (Test-Path $stderr) { (Get-Content $stderr -Tail 8) -join ' ' } else { 'No server output was captured.' }
        throw ('XAMPP Apache did not become ready on TCP/80 and TCP/443. {0}' -f $detail)
    }

    $state.backend = [pscustomobject]@{
        pid = $process.Id
        executable = $apache
        config = $apacheLocalConfig
        startedAt = (Get-Date).ToString('o')
    }
    Save-State
    Write-Output 'Apache backend started: http://localhost/webservice_TourMngmt_project/backend/public'
    Write-Output 'API base URL: http://localhost/webservice_TourMngmt_project/backend/public/api/v1'
}

$startFrontend = $Service -in @('frontend', 'full')
$startBackend = $Service -in @('backend', 'full')

if ($startBackend -and -not (Test-TrackedBackend)) {
    foreach ($port in @(80, 443)) { Assert-PortAvailable $port }
}
if ($startFrontend -and -not (Test-TrackedFrontend)) {
    Assert-PortAvailable $frontendPort
}
if ($startBackend -and -not (Test-TrackedBackend)) {
    if (Test-Path $apachePidFile) {
        throw ('Apache PID file already exists at {0}. The task will not remove it or stop the process it may identify.' -f $apachePidFile)
    }
    Test-RequiredApacheConfiguration
}
if ($startFrontend -and -not (Test-TrackedFrontend)) {
    $null = Get-PythonExecutable
}

if ($startBackend) { Start-Backend }
if ($startFrontend) { Start-Frontend }

$mariaDbListeners = @(Get-PortListeners 3306)
if ($mariaDbListeners.Count -eq 0) {
    Write-Warning 'MariaDB is not listening on TCP/3306. Start MySQL from the XAMPP Control Panel; this task does not start or stop the database.'
}
if (-not (Test-Path (Join-Path $projectRoot '.env')) -and
    ([string]::IsNullOrWhiteSpace($env:DB_USER) -or [string]::IsNullOrWhiteSpace($env:DB_PASSWORD))) {
    Write-Warning 'Backend DB_USER/DB_PASSWORD configuration is not detected. The API health check may fail until approved local credentials are configured; no values were read or displayed.'
}
