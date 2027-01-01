$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$xamppRoot = 'C:\xampp'
$apache = Join-Path $xamppRoot 'apache\bin\httpd.exe'
$apacheConfig = Join-Path $xamppRoot 'apache\conf\httpd.conf'
$php = Join-Path $xamppRoot 'php\php.exe'
$mariaDb = Join-Path $xamppRoot 'mysql\bin\mysqld.exe'
$issues = 0

function Write-Check {
    param(
        [string]$Name,
        [bool]$Passed,
        [string]$Detail
    )

    $status = if ($Passed) { 'OK' } else { 'MISSING/INVALID' }
    Write-Output ('[{0}] {1}: {2}' -f $status, $Name, $Detail)
    if (-not $Passed) {
        $script:issues++
    }
}

function Get-PortListeners {
    param([int]$Port)

    return @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

Write-Output 'Group 9 local development environment check'
Write-Output ('Project: {0}' -f $projectRoot)

$pythonCommand = Get-Command python -ErrorAction SilentlyContinue
$pythonExecutable = $null
$pythonDetail = 'Python launcher/interpreter not found'
if ($null -ne $pythonCommand) {
    $pythonPath = & $pythonCommand.Source -c 'import sys; print(sys.executable)' 2>$null
    if ($LASTEXITCODE -eq 0 -and $pythonPath) {
        $pythonExecutable = ($pythonPath | Select-Object -Last 1).Trim()
        $pythonDetail = '{0} ({1})' -f $pythonExecutable, ((& $pythonExecutable --version 2>&1) -join ' ')
    }
}
Write-Check 'Python' ($null -ne $pythonExecutable -and (Test-Path $pythonExecutable)) $pythonDetail

$phpVersion = $null
$phpReady = $false
if (Test-Path $php) {
    $phpVersion = (& $php -r 'echo PHP_VERSION;' 2>$null | Select-Object -Last 1)
    $phpReady = $LASTEXITCODE -eq 0 -and $null -ne $phpVersion
}
$phpDetail = if ($phpReady) { '{0} (PHP {1})' -f $php, $phpVersion } else { 'Expected XAMPP PHP executable was not found or failed' }
Write-Check 'XAMPP PHP' $phpReady $phpDetail

$pdoModules = @()
if (Test-Path $php) {
    $pdoModules = @(& $php -m 2>$null | ForEach-Object { $_.Trim().ToLowerInvariant() })
}
$pdoReady = $pdoModules -contains 'pdo' -and $pdoModules -contains 'pdo_mysql'
$pdoDetail = if ($pdoReady) { 'PDO and pdo_mysql are enabled' } else { 'Enable PDO and pdo_mysql in the XAMPP PHP configuration' }
Write-Check 'PHP database driver' $pdoReady $pdoDetail

$apacheReady = (Test-Path $apache) -and (Test-Path $apacheConfig)
$apacheSyntax = $false
$rewriteReady = $false
if ($apacheReady) {
    $previousErrorAction = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $syntaxOutput = & $apache -f $apacheConfig -t 2>&1
        $apacheSyntax = $LASTEXITCODE -eq 0
        $moduleOutput = & $apache -f $apacheConfig -M 2>&1
        $rewriteReady = $LASTEXITCODE -eq 0 -and ($moduleOutput -join "`n") -match 'rewrite_module'
    } finally {
        $ErrorActionPreference = $previousErrorAction
    }
    $syntaxOutput | ForEach-Object { Write-Output ('Apache: {0}' -f $_) }
}
$apacheDetail = if ($apacheReady) { 'httpd.conf syntax check' } else { 'Expected XAMPP Apache executable/configuration was not found' }
$rewriteDetail = if ($rewriteReady) { 'rewrite_module is loaded' } else { 'Enable mod_rewrite in httpd.conf' }
Write-Check 'XAMPP Apache configuration' $apacheSyntax $apacheDetail
Write-Check 'Apache mod_rewrite' $rewriteReady $rewriteDetail

$httpdContents = if (Test-Path $apacheConfig) { Get-Content $apacheConfig -Raw } else { '' }
$documentRootReady = $httpdContents -match '(?m)^\s*DocumentRoot\s+"?C:/xampp/htdocs"?\s*$'
$overrideReady = $httpdContents -match '(?m)^\s*AllowOverride\s+All\s*$'
Write-Check 'Apache document root' $documentRootReady 'The startup task uses a narrow Alias to backend/public; it does not depend on the htdocs project junction'
Write-Check 'Apache .htaccess support' $overrideReady 'AllowOverride All is configured for the XAMPP htdocs tree'

$mariaVersion = $null
$mariaExecutableReady = $false
if (Test-Path $mariaDb) {
    $mariaVersion = (& $mariaDb --version 2>&1 | Select-Object -Last 1)
    $mariaExecutableReady = $LASTEXITCODE -eq 0 -and $null -ne $mariaVersion
}
$mariaDetail = if ($mariaExecutableReady) { $mariaVersion.Trim() } else { 'Expected XAMPP MariaDB executable was not found' }
Write-Check 'XAMPP MariaDB executable' $mariaExecutableReady $mariaDetail

$envReady = (Test-Path (Join-Path $projectRoot '.env')) -or (
    -not [string]::IsNullOrWhiteSpace($env:DB_USER) -and
    -not [string]::IsNullOrWhiteSpace($env:DB_PASSWORD)
)
$envDetail = if ($envReady) { 'Configuration presence detected; values were not read or displayed' } else { 'No .env file or DB_USER/DB_PASSWORD environment values detected' }
Write-Check 'Backend database credentials' $envReady $envDetail

$mariaListeners = Get-PortListeners 3306
$mariaProcessReady = $false
foreach ($listener in $mariaListeners) {
    $process = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $listener.OwningProcess) -ErrorAction SilentlyContinue
    if ($null -ne $process -and $process.ExecutablePath -and
        $process.ExecutablePath.Equals((Join-Path $xamppRoot 'mysql\bin\mysqld.exe'), [StringComparison]::OrdinalIgnoreCase)) {
        $mariaProcessReady = $true
    }
}
if ($mariaProcessReady) {
    Write-Output '[OK] XAMPP MariaDB: mysqld.exe is listening on TCP/3306'
} elseif ($mariaListeners.Count -gt 0) {
    Write-Output '[WARNING] TCP/3306 is occupied by a process that was not verified as XAMPP MariaDB'
} else {
    Write-Output '[WARNING] XAMPP MariaDB is not listening on TCP/3306; start MySQL from the XAMPP Control Panel if the API needs the database'
}

foreach ($port in @(80, 443, 8000)) {
    $listeners = Get-PortListeners $port
    if ($listeners.Count -eq 0) {
        Write-Output ('[AVAILABLE] TCP/{0}' -f $port)
        continue
    }

    foreach ($processId in ($listeners.OwningProcess | Sort-Object -Unique)) {
        $process = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $processId) -ErrorAction SilentlyContinue
        $processName = if ($null -ne $process) { $process.Name } else { 'unknown process' }
        Write-Output ('[OCCUPIED] TCP/{0}: {1} (PID {2}); the startup task will not terminate it' -f $port, $processName, $processId)
    }
}

if ($issues -gt 0) {
    exit 1
}
