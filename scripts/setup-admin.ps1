# One-time setup for the portable Windows installation. Secrets stay outside the checkout.
param([Parameter(Mandatory=$true)][string]$Email)
$ErrorActionPreference = 'Stop'
if ($Email -notmatch '^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$' -or $Email.Length -gt 200) {
    throw 'Use a dedicated administrator email address.'
}
$root = Join-Path $env:LOCALAPPDATA 'SkillBridgeAI'
$destination = Join-Path $root 'private'
$java = Join-Path $root 'jdk21.0.13_1\bin\java.exe'
$jar = Join-Path $PSScriptRoot '..\backend\target\skillbridge.jar'
if (!(Test-Path -LiteralPath $jar) -or !(Test-Path -LiteralPath $java) -or !(Test-Path -LiteralPath "$root\local.properties")) {
    throw 'Build the V07 JAR on the configured Windows installation first.'
}
if (Test-Path -LiteralPath $destination) {
    throw 'The private settings folder already exists. Keep the existing encryption key and rotate only the login settings.'
}
New-Item -ItemType Directory -Path $destination | Out-Null
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $destination /inheritance:r /grant:r ($user + ':(OI)(CI)F') | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict access to the private folder.' }
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $bytes = New-Object byte[] 32
    $random.GetBytes($bytes)
    $password = [Convert]::ToBase64String($bytes)
    $random.GetBytes($bytes)
    $key = [Convert]::ToBase64String($bytes)
    $hash = $password | & $java -jar $jar --hash-admin
    if ($LASTEXITCODE -ne 0 -or $hash.Length -ne 60) { throw 'BCrypt generation failed.' }
    $secure = ConvertTo-SecureString -String $password -AsPlainText -Force
    $credential = [System.Management.Automation.PSCredential]::new($Email,$secure)
    $credential | Export-Clixml -LiteralPath "$destination\admin.xml"
    @("ADMIN_EMAIL=$Email","ADMIN_PASSWORD_HASH=$hash","VERIFICATION_KEY=$key") |
        Set-Content -LiteralPath "$destination\admin.env" -Encoding ascii
    Write-Output 'Admin settings created. Restart Spring Boot to provision the account.'
} finally {
    $random.Dispose()
}
