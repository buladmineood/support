# Общи функции на скриптовете. Не се пуска само.
$ErrorActionPreference = 'Stop'
$FaylKlyuchove = Join-Path (Split-Path $PSScriptRoot -Parent) '.dev.vars'

function Convert-KamJson($x) {
  # Само ASCII, за да не зависи кирилицата от кодирането на PowerShell 5.1.
  $j = ConvertTo-Json -InputObject $x -Depth 20 -Compress
  [regex]::Replace($j, '[^\x00-\x7F]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
}
function Invoke-Graf([string]$Metod, [string]$Pat, $Telo) {
  $p = @{ Method = $Metod; Uri = "https://graph.microsoft.com/$Pat"; OutputType = 'PSObject' }
  if ($null -ne $Telo) { $p.Body = Convert-KamJson $Telo; $p.ContentType = 'application/json' }
  Invoke-MgGraphRequest @p
}
function Read-Klyuchove {
  $k = [ordered]@{}
  if (Test-Path $FaylKlyuchove) {
    foreach ($red in [IO.File]::ReadAllLines($FaylKlyuchove)) { if ($red -match '^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$') { $k[$Matches[1]] = $Matches[2] } }
  }
  $k
}
function New-Sertifikat([datetime]$Kray) {
  # Сертификат вместо парола. Личният ключ остава в .dev.vars, в Microsoft отива само явната част.
  $cng = 'System.Security.Cryptography'
  $p = New-Object "$cng.CngKeyCreationParameters"; $p.ExportPolicy = 'AllowPlaintextExport'
  $p.Parameters.Add((New-Object "$cng.CngProperty" 'Length', ([BitConverter]::GetBytes(2048)), 'None'))
  $rsa = New-Object "$cng.RSACng" ([Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::Rsa, [NullString]::Value, $p))
  $iskane = New-Object "$cng.X509Certificates.CertificateRequest" 'CN=buladmin-support', $rsa, ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $sert = $iskane.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]$Kray)
  $sha = [Security.Cryptography.SHA256]::Create()
  [pscustomobject]@{
    Lichen = [Convert]::ToBase64String($rsa.Key.Export([Security.Cryptography.CngKeyBlobFormat]::Pkcs8PrivateBlob))
    Otpechatak = [Convert]::ToBase64String($sha.ComputeHash($sert.RawData)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    Yaven = [Convert]::ToBase64String($sert.RawData)
  }
}
function Invoke-Pak([scriptblock]$Rabota) {
  # Новото приложение се появява в Microsoft след няколко секунди.
  for ($i = 1; ; $i++) { try { return & $Rabota } catch { if ($i -ge 6) { throw }; Start-Sleep 5 } }
}
function Save-Klyuchove($k) { [IO.File]::WriteAllLines($FaylKlyuchove, [string[]]($k.Keys | ForEach-Object { "$_=""$($k[$_])""" })) }
function Get-Sertifikati([string]$Id) { @((Invoke-Graf GET "v1.0/applications/$Id`?`$select=keyCredentials").keyCredentials | Where-Object { $_ -and [datetime]$_.endDateTime -gt (Get-Date) }) }
function Test-Sertifikat([string]$Id) {
  # Има ли сертификат, който важи поне още 60 дни.
  [bool]@(Get-Sertifikati $Id | Where-Object { [datetime]$_.endDateTime -gt (Get-Date).AddDays(60) }).Count
}
function Add-Sertifikat([string]$Id, $Sert) {
  # Старият сертификат остава, докато изтече, за да не спре публикуваната версия при подновяване.
  $null = Invoke-Graf PATCH "v1.0/applications/$Id" @{ keyCredentials = @(Get-Sertifikati $Id) + @(@{ type = 'AsymmetricX509Cert'; usage = 'Verify'; displayName = 'Cloudflare'; key = $Sert.Yaven }) }
}
function Connect-Organizatsiya([string[]]$Prava, [string]$Organizatsiya) {
  if (-not (Get-Command Connect-MgGraph -ErrorAction SilentlyContinue)) { throw 'Липсва модул. Пуснете: Install-Module Microsoft.Graph.Authentication -Scope CurrentUser' }
  $vhod = @{}; if ($Organizatsiya) { $vhod.TenantId = $Organizatsiya }
  Connect-MgGraph @vhod -Scopes $Prava -NoWelcome -ContextScope Process
  $org = (Invoke-Graf GET 'v1.0/organization?$select=id,displayName').value[0]
  $akaunt = (Get-MgContext).Account
  Write-Host "Организация: $($org.displayName)"
  Write-Host "Влезли сте като: $akaunt"
  if ($Organizatsiya) { if ($org.id -ne $Organizatsiya) { throw 'Това не е посочената организация. Нищо не е променено.' } }
  elseif ((Read-Host 'Това ли е организацията на БУЛАДМИН? Напишете да') -ne 'да') { throw 'Спряно. Нищо не е променено.' }
  [pscustomobject]@{ id = $org.id; Akaunt = $akaunt }
}
