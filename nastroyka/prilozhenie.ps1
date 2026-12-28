<#
Стъпка 1 от 2. Пуска се веднъж от администратор на Microsoft 365. Може да се повтори: готовото се прескача.
Прави приложението „БУЛАДМИН support, поща“ без никакви права в Entra. Правата за кутията се дават в poshta.ps1.
Нов сертификат се прави, ако сегашният изтича до 60 дни или с -Nov. Ключовете се записват в .dev.vars, който не влиза в репото.

  Install-Module Microsoft.Graph.Authentication -Scope CurrentUser                # веднъж
  powershell -ExecutionPolicy Bypass -File nastroyka\prilozhenie.ps1
#>
param([int]$Mesetsi = 12, [switch]$Nov, [string]$Organizatsiya)
. (Join-Path $PSScriptRoot 'obshto.ps1')
$IME = 'БУЛАДМИН support, поща'

$org = Connect-Organizatsiya @('Application.ReadWrite.All', 'Organization.Read.All') $Organizatsiya
$k = Read-Klyuchove
if ($k.SP_TENANT -and $k.SP_TENANT -ne $org.id) { throw 'В .dev.vars е записана друга организация. Нищо не е променено.' }

$app = (Invoke-Graf GET "v1.0/applications?`$filter=displayName eq '$([Uri]::EscapeDataString($IME))'").value | Select-Object -First 1
if (-not $app) {
  $app = Invoke-Graf POST 'v1.0/applications' @{ displayName = $IME; signInAudience = 'AzureADMyOrg' }
  Write-Host "Създадено е приложението $IME."
}
$sp = (Invoke-Graf GET "v1.0/servicePrincipals?`$filter=appId eq '$($app.appId)'").value | Select-Object -First 1
if (-not $sp) { $sp = Invoke-Pak { Invoke-Graf POST 'v1.0/servicePrincipals' @{ appId = $app.appId } } }
if ($Nov -or -not $k.SP_KLYUCH -or $k.SP_KLIENT -ne $app.appId -or -not (Test-Sertifikat $app.id)) {
  $kray = (Get-Date).ToUniversalTime().AddMonths($Mesetsi)
  $sert = New-Sertifikat $kray
  Invoke-Pak { Add-Sertifikat $app.id $sert }
  $k['SP_KLYUCH'] = $sert.Lichen; $k['SP_SERTIFIKAT'] = $sert.Otpechatak
  Write-Host "Нов сертификат до $($kray.ToString('dd.MM.yyyy'))."
}
$k['SP_TENANT'] = $org.id; $k['SP_KLIENT'] = $app.appId; $k['SP_OBEKT'] = $sp.id
if (-not $k.ID_TAYNA) {
  $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  $k['ID_TAYNA'] = [BitConverter]::ToString($b).Replace('-', '').ToLower()
  Write-Host 'Направена е ID_TAYNA. Впишете същата стойност като USLUGA_SUPPORT_TAYNA в .dev.vars на id.'
}
Save-Klyuchove $k
Write-Host 'Готово. Следва: powershell -ExecutionPolicy Bypass -File nastroyka\poshta.ps1'
