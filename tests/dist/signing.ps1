# The steps of a signed release (tools/make_dist.ps1), with a certificate that exists only in
# the memory of this program and that no computer trusts. Started by tests/suite/products.asmo.
#   powershell -File tests/dist/signing.ps1 WORK [VSIX]      WORK: an empty folder
param([string]$Work, [string]$Vsix = '')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath([IO.Path]::Combine($PSScriptRoot, '..\..'))
$script:good = 0; $script:bad = 0
function Say([string]$Name, [bool]$Good, $Text) {
    if ($Good) { $script:good++; return }
    $script:bad++
    Write-Output "FAIL dist/signing_$Name"; Write-Output ($Text -join "`n")
}
function Step([string[]]$More) {
    $ErrorActionPreference = 'Continue'         # what goes to the error output is no error here
    $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$root\tools\make_dist.ps1" -Out $out1 @More 2>&1 | ForEach-Object { "$_" }
    return @{ Code = $LASTEXITCODE; Text = ($out -join "`n") }
}
function Expect([string]$Name, $R, [int]$Code, [string]$What) { Say $Name ($R.Code -eq $Code -and $R.Text.Contains($What)) "exit $($R.Code)", $R.Text }

$rsa = [Security.Cryptography.RSA]::Create(2048)
$request = New-Object Security.Cryptography.X509Certificates.CertificateRequest 'CN=Asmora signing test', $rsa, ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
$use = New-Object Security.Cryptography.OidCollection
[void]$use.Add((New-Object Security.Cryptography.Oid '1.3.6.1.5.5.7.3.3'))
$request.CertificateExtensions.Add((New-Object Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension $use, $true))
$certificate = $request.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddDays(1))
function Sign([string]$From, [string]$To) {
    if (Test-Path $To) { Remove-Item -Recurse $To }
    Copy-Item -Recurse $From $To
    Get-ChildItem $To | ForEach-Object { [void](Set-AuthenticodeSignature -LiteralPath $_.FullName -Certificate $certificate -HashAlgorithm SHA256) }
}

[void][IO.Directory]::CreateDirectory($Work)
$Work = (Resolve-Path -LiteralPath $Work).ProviderPath
$out1 = "$Work\out"
$with = @(); if ($Vsix) { $with = '-Vsix', $Vsix }
Expect 'programs' (Step (@('-Step', 'programs') + $with)) 0 '5 programs to sign'
Say 'names' (-not (Compare-Object (Get-ChildItem "$out1\to-sign" | ForEach-Object Name) 'asmora.exe', 'asmorac.exe', 'asmora-lsp.exe', 'asmora-link.exe', 'uninstall.exe')) (Get-ChildItem "$out1\to-sign")
foreach ($f in Get-ChildItem "$out1\to-sign") {
    Say "version_$($f.BaseName)" ($f.VersionInfo.ProductName -eq 'Asmora' -and $f.VersionInfo.ProductVersion -eq [IO.File]::ReadAllText("$root\VERSION").Trim() -and $f.VersionInfo.FileDescription) $f.VersionInfo
}

# what must not get in
Expect 'not_signed' (Step '-Step', 'package', '-Signed', "$out1\to-sign") 1 'asmora.exe is not signed'
Sign "$out1\to-sign" "$Work\signed"
Expect 'unknown_signer' (Step '-Step', 'package', '-Signed', "$Work\signed") 1 'the signature of asmora.exe is not valid'
$file = "$Work\signed\asmora.exe"
$bytes = [IO.File]::ReadAllBytes($file)
$bytes[4096] = $bytes[4096] -bxor 1
[IO.File]::WriteAllBytes($file, $bytes)
Expect 'changed' (Step '-Step', 'package', '-Signed', "$Work\signed", '-AnySigner') 1 'the signed asmora.exe is not the one that was made here'
$bytes[4096] = $bytes[4096] -bxor 1
$bytes[$bytes.Length - 40] = $bytes[$bytes.Length - 40] -bxor 1
[IO.File]::WriteAllBytes($file, $bytes + (New-Object byte[] 8))
Expect 'something_behind' (Step '-Step', 'package', '-Signed', "$Work\signed", '-AnySigner') 1 'something is behind the signature'
[IO.File]::Delete($file)
Expect 'one_missing' (Step '-Step', 'package', '-Signed', "$Work\signed", '-AnySigner') 1 'no signed asmora.exe'
Expect 'no_folder' (Step '-Step', 'package') 1 '-Signed goes with'

# all of it
Sign "$out1\to-sign" "$Work\signed"
Expect 'package' (Step '-Step', 'package', '-Signed', "$Work\signed", '-AnySigner') 0 'uninstall.exe, signed by Asmora signing test'
Sign "$out1\to-sign-setup" "$Work\signed-setup"
Expect 'finish' (Step '-Step', 'finish', '-Signed', "$Work\signed-setup", '-AnySigner') 0 'setup.exe, signed by Asmora signing test'
$setup = (Get-ChildItem "$out1\asmora-*-setup.exe").FullName
foreach ($f in @($setup) + (Get-ChildItem "$out1\to-sign" | ForEach-Object { (Get-ChildItem "$out1\Asmora" -Recurse -Filter $_.Name).FullName })) {
    Say "has_signature_$([IO.Path]::GetFileName($f))" ((Get-AuthenticodeSignature -LiteralPath $f).SignerCertificate.Thumbprint -eq $certificate.Thumbprint) $f
}
foreach ($line in [IO.File]::ReadAllLines("$out1\SHA256SUMS.txt")) {
    $sum, $name = $line -split ' \*', 2
    Say "sum_$name" ((Get-FileHash "$out1\$name").Hash -eq $sum) $line
}
$p = Start-Process $setup '--verify' -PassThru -Wait
Say 'installer_verify' ($p.ExitCode -eq 0) "exit $($p.ExitCode)"
$to = "$Work\installed"
$own = '--user --app-key Software\AsmoraSigningTest --path-key Software\AsmoraSigningTestPath'
$p = Start-Process $setup "--quiet --no-path --no-vscode --to `"$to`" $own" -PassThru -Wait
Say 'install' ($p.ExitCode -eq 0 -and (Test-Path "$to\bin\asmora.exe")) "exit $($p.ExitCode)"
[IO.File]::WriteAllText("$Work\signed_hello.asmo", "process main() { io.println(`"signed`"); }`n")
Push-Location $Work
foreach ($c in 'asmora', 'asmorac') { $said = & "$to\bin\$c.exe" run signed_hello.asmo; Say "run_$c" ($LASTEXITCODE -eq 0 -and @($said)[-1] -eq 'signed') $said }
Pop-Location
$p = Start-Process "$to\uninstall.exe" "--quiet $own" -PassThru -Wait
for ($i = 0; $i -lt 100 -and (Test-Path $to); $i++) { Start-Sleep -Milliseconds 100 }
Say 'uninstall' ($p.ExitCode -eq 0 -and -not (Test-Path $to)) "exit $($p.ExitCode)"
Remove-Item 'HKCU:\Software\AsmoraSigningTest', 'HKCU:\Software\AsmoraSigningTestPath' -ErrorAction SilentlyContinue
Write-Output "passed: $good   failed: $bad"
if ($bad) { exit 1 }
