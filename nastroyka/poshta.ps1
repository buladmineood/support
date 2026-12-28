<#
Стъпка 2 от 2, след prilozhenie.ps1. Пуска се от администратор на Exchange. Може да се повтори.
Дава на приложението право да чете, да подрежда и да праща само от изброените кутии. Кутиите вече съществуват.
Списъкът заменя предишния: кутия, която не е в него, губи правото. Затова изброявайте всички.
Промяната влиза в сила до 2 часа.

  Install-Module ExchangeOnlineManagement -Scope CurrentUser                      # веднъж
  powershell -ExecutionPolicy Bypass -File nastroyka\poshta.ps1

  powershell -ExecutionPolicy Bypass -File nastroyka\poshta.ps1 -Kutii "support@buladmin.eu,nova@buladmin.eu"

С -KopiyaOtOutlook писмата, които служител прати от Outlook от името на кутията, остават и в нейните „Изпратени“.
Без това Outlook ги пази само при служителя и системата не ги вижда.
#>
param([string]$Kutii = 'support@buladmin.eu', [switch]$KopiyaOtOutlook)
$ErrorActionPreference = 'Stop'
$Adresi = @($Kutii.ToLower() -split '[,;\s]+' | Where-Object { $_ } | Select-Object -Unique)
if (-not $Adresi.Count) { throw 'Посочете поне една кутия.' }
$k = @{}
foreach ($red in [IO.File]::ReadAllLines((Join-Path (Split-Path $PSScriptRoot -Parent) '.dev.vars'))) { if ($red -match '^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$') { $k[$Matches[1]] = $Matches[2] } }
if (-not $k.SP_KLIENT -or -not $k.SP_OBEKT) { throw 'Първо пуснете nastroyka\prilozhenie.ps1.' }
if (-not (Get-Command Connect-ExchangeOnline -ErrorAction SilentlyContinue)) { throw 'Липсва модул. Пуснете: Install-Module ExchangeOnlineManagement -Scope CurrentUser' }
$IME = 'БУЛАДМИН support, поща'; $OBHVAT = 'БУЛАДМИН support, кутия'; $ROLI = 'Application Mail.ReadWrite', 'Application Mail.Send'; $obekt = $k.SP_OBEKT

Connect-ExchangeOnline -ShowBanner:$false -DisableWAM # входът е в браузъра
try {
  $vrazka = Get-ConnectionInformation | Select-Object -First 1
  if ("$($vrazka.TenantID)" -ne $k.SP_TENANT) { throw 'Влезли сте в друга организация. Нищо не е променено.' }
  Write-Host "Влезли сте като: $($vrazka.UserPrincipalName)"

  # Първо се проверяват всички кутии и чак после се променя нещо.
  $kutiite = @(foreach ($adres in $Adresi) {
    $m = Get-Mailbox -Identity $adres -ErrorAction SilentlyContinue
    if (-not $m) { throw "Няма кутия $adres. Нищо не е променено." }
    if ("$($m.PrimarySmtpAddress)" -ne $adres) { throw "Адресът $adres е допълнителен на $($m.PrimarySmtpAddress). Нищо не е променено." }
    Write-Host "Ползва се кутията $adres, $($m.DisplayName) ($($m.RecipientTypeDetails))."
    $m
  })

  if (-not (Get-ServicePrincipal -Identity $obekt -ErrorAction SilentlyContinue)) { $null = New-ServicePrincipal -AppId $k.SP_KLIENT -ObjectId $obekt -DisplayName $IME }
  $filtar = ($kutiite | ForEach-Object { "ExchangeGuid -eq '$($_.ExchangeGuid)'" }) -join ' -or '
  if (Get-ManagementScope -Identity $OBHVAT -ErrorAction SilentlyContinue) { Set-ManagementScope -Identity $OBHVAT -RecipientRestrictionFilter $filtar } else { $null = New-ManagementScope -Name $OBHVAT -RecipientRestrictionFilter $filtar }
  $dadeni = @(Test-ServicePrincipalAuthorization -Identity $obekt -Resource $Adresi[0])
  foreach ($rolya in $ROLI) { if (-not ($dadeni | Where-Object { $_.RoleName -eq $rolya })) { $null = New-ManagementRoleAssignment -App $obekt -Role $rolya -CustomResourceScope $OBHVAT } }

  # Проверка: правата са за тези кутии и за никоя друга.
  foreach ($adres in $Adresi) {
    $dadeni = @(Test-ServicePrincipalAuthorization -Identity $obekt -Resource $adres)
    foreach ($rolya in $ROLI) { if (-not ($dadeni | Where-Object { $_.RoleName -eq $rolya -and "$($_.InScope)" -eq 'True' })) { throw "Правото $rolya не важи за $adres." } }
  }
  $nashi = @($kutiite | ForEach-Object { "$($_.ExchangeGuid)" })
  $druga = Get-Mailbox -ResultSize 50 -WarningAction SilentlyContinue | Where-Object { $nashi -notcontains "$($_.ExchangeGuid)" } | Select-Object -First 1
  if ($druga -and (Test-ServicePrincipalAuthorization -Identity $obekt -Resource $druga.PrimarySmtpAddress | Where-Object { "$($_.InScope)" -eq 'True' })) { throw 'Правата важат и за чужда кутия. Проверете обхвата в Exchange.' }

  if ($KopiyaOtOutlook) { foreach ($adres in $Adresi) { Set-Mailbox -Identity $adres -MessageCopyForSentAsEnabled $true -MessageCopyForSendOnBehalfEnabled $true }; Write-Host 'Пратеното от Outlook вече остава и в общите кутии.' }
  Write-Host "Готово. Приложението работи само с $($Adresi -join ', ')."
} finally { Disconnect-ExchangeOnline -Confirm:$false }
