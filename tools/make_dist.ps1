# Puts the programs that were built in this checkout and what belongs to them into a folder
# and a ZIP file (docs/RELEASING.md). tools/make_release.sh does that for a release, from a
# clean clone; the tests use it on what is in build\.
#   powershell -ExecutionPolicy Bypass -File tools/make_dist.ps1 [-Out build\dist] [-Vsix FILE]
# Makes OUT\Asmora\, OUT\asmora-VERSION-windows-x64.zip, .manifest.json, the installer
# OUT\asmora-VERSION-setup.exe and SHA256SUMS.txt.
# The same programs and sources give the same bytes, whenever and wherever it runs.
#
# For a signed release (docs/RELEASING.md) it runs three times with the same -Out:
#   -Step programs                   the folder; our programs, still to be signed, in OUT\to-sign
#   -Step package -Signed FOLDER     puts those from FOLDER in, then the ZIP file and the installer,
#                                    which is then in OUT\to-sign-setup
#   -Step finish -Signed FOLDER      takes the installer from FOLDER; checksums
# A signed program has to be the one that was made here, byte for byte, with a signature that
# Windows trusts. -AnySigner, for tests, takes one of an unknown signer.
param([string]$Out = 'build\dist', [string]$Vsix = '', [ValidateSet('all', 'programs', 'package', 'finish')][string]$Step = 'all', [string]$Signed = '', [switch]$AnySigner)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath([IO.Path]::Combine($PSScriptRoot, '..'))
if (-not [IO.Path]::IsPathRooted($Out)) { $Out = [IO.Path]::Combine($root, $Out) }
$utf8 = New-Object Text.UTF8Encoding $false
function Stop-Dist([string]$Text) { [Console]::Error.WriteLine("error: $Text"); exit 1 }
function At([string]$Path) { return [IO.Path]::Combine($root, $Path) }
function Get-Sha([string]$File) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($File))) -replace '-', '').ToLower() } finally { $sha.Dispose() }
}

$version = [IO.File]::ReadAllText((At 'VERSION')).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$') { Stop-Dist "VERSION is not a version: $version" }
$commit = (& git -C $root rev-parse HEAD)
if ($LASTEXITCODE) { Stop-Dist 'this is not a Git checkout' }
$date = [DateTimeOffset]::Parse((& git -C $root show -s --format=%cI HEAD)).ToUniversalTime()

$stage = [IO.Path]::Combine($Out, 'Asmora')
$setup = [IO.Path]::Combine($Out, "asmora-$version-setup.exe")
$zip = [IO.Path]::Combine($Out, "asmora-$version-windows-x64.zip")
$copy = [IO.Path]::Combine($Out, "asmora-$version-windows-x64.manifest.json")
$ours = [ordered]@{
    'bin/asmora.exe'        = 'Asmora compiler'
    'bin/asmorac.exe'       = 'Asmora compiler, written in Asmora'
    'bin/asmora-lsp.exe'    = 'Asmora language server'
    'tools/asmora-link.exe' = 'Asmora linker'
    'uninstall.exe'         = ''        # has it from its source
}
Add-Type -Path (At 'tools/setup/program.cs')

# ---- programs that come back signed
function Reset-Folder([string]$Name) {
    $folder = [IO.Path]::Combine($Out, $Name)
    if ([IO.Directory]::Exists($folder)) { [IO.Directory]::Delete($folder, $true) }
    return [IO.Directory]::CreateDirectory($folder).FullName
}
function Use-Signed([string]$File) {
    $name = [IO.Path]::GetFileName($File)
    $from = [IO.Path]::Combine([IO.Path]::GetFullPath([IO.Path]::Combine($PWD.ProviderPath, $Signed)), $name)
    if (-not [IO.File]::Exists($from)) { Stop-Dist "no signed $name in $Signed" }
    if (-not [IO.File]::Exists($File)) { Stop-Dist "missing: $File (was the step before this one done?)" }
    try { $same = [AsmoraProgram]::Same($File, $from) } catch { Stop-Dist "${name}: $($_.Exception.InnerException.Message)" }
    if (-not $same) { Stop-Dist "the signed $name is not the one that was made here" }
    $s = Get-AuthenticodeSignature -LiteralPath $from
    if ($null -eq $s.SignerCertificate) { Stop-Dist "$name is not signed" }
    if ($s.Status -eq 'HashMismatch' -or ($s.Status -ne 'Valid' -and -not $AnySigner)) { Stop-Dist "the signature of $name is not valid: $($s.StatusMessage)" }
    [IO.File]::WriteAllBytes($File, [IO.File]::ReadAllBytes($from))
    Write-Output "$name, signed by $($s.SignerCertificate.GetNameInfo('SimpleName', $false))"
}
function Write-Sums {
    $sums = foreach ($f in $zip, $copy, $setup) { "$(Get-Sha $f) *$([IO.Path]::GetFileName($f))" }
    [IO.File]::WriteAllText([IO.Path]::Combine($Out, 'SHA256SUMS.txt'), ($sums -join "`n") + "`n", $utf8)
    $sums
}
if (($Step -in 'package', 'finish') -ne [bool]$Signed) { Stop-Dist '-Signed goes with -Step package and -Step finish' }
if ($Step -eq 'finish') { Use-Signed $setup; Write-Sums; exit 0 }

if ($Step -ne 'package') {
if ([IO.Directory]::Exists($stage)) { [IO.Directory]::Delete($stage, $true) }
[void][IO.Directory]::CreateDirectory($stage)
}

# ---- files
function Add-File([string]$From, [string]$To) {
    $from = At $From
    if (-not [IO.File]::Exists($from)) { Stop-Dist "missing: $From (docs/RELEASING.md says how to make it)" }
    $file = [IO.Path]::Combine($stage, $To.Replace('/', '\'))
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    if ($To -match '\.(exe|obj|vsix|ico)$') { [IO.File]::WriteAllBytes($file, [IO.File]::ReadAllBytes($from)); return }
    # text: the ends of lines depend on the settings of Git; not in here
    $text = [IO.File]::ReadAllText($from).Replace("`r`n", "`n")
    if ($To -match '\.(cmd|conf)$') { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($file, $text, $utf8)
}
function Add-Folder([string]$From, [string]$To, [string]$Pattern) {
    foreach ($f in [IO.Directory]::GetFiles((At $From), '*', 'AllDirectories')) {
        $n = $f.Substring((At $From).Length).Replace('\', '/')
        if ($n -match $Pattern -and $n -notmatch '/(build|packages)/') { Add-File "$From$n" "$To$n" }
    }
}
if ($Step -ne 'package') {
Add-File 'build/asmora.exe' 'bin/asmora.exe'
Add-File 'build/self/asmorac.exe' 'bin/asmorac.exe'
Add-File 'build/self/asmora-lsp.exe' 'bin/asmora-lsp.exe'
Add-File 'build/self/asmora-link.exe' 'tools/asmora-link.exe'
Add-File 'tools/nasm/nasm.exe' 'tools/nasm/nasm.exe'
foreach ($n in 'LICENSE', 'LICENSE.zlib', 'COPYING.MinGW-w64-runtime.txt') { Add-File "tools/nasm/$n" "tools/nasm/$n" }
foreach ($n in 'toolchain.conf', 'install.ps1', 'install.cmd', 'uninstall.ps1', 'README.md') { Add-File "tools/dist/$n" $n }
Add-File 'tools/setup/asmora.ico' 'asmora.ico'
Add-File 'VERSION' 'VERSION'
Add-File 'THIRD_PARTY_NOTICES.md' 'THIRD_PARTY_NOTICES.md'
Add-File 'LICENSE' 'LICENSE'
Add-Folder 'std' 'std' '\.asmo$'
Add-Folder 'examples' 'examples' '\.(asmo|toml|md|txt|expected)$'
foreach ($n in 'INSTALLATION', 'BEGINNER_GUIDE', 'LANGUAGE_SPEC', 'STDLIB', 'PACKAGES', 'EDITOR_SETUP', 'LICENSING') { Add-File "docs/$n.md" "docs/$n.md" }
if ($Vsix) { Add-File $Vsix "editors/asmora-language-$version.vsix" }

}

# ---- the assembler is the one that was checked
$pinned = ([IO.File]::ReadAllText((At 'tools/nasm/SHA256SUMS')) -split '\s+')[0]
$nasm = [IO.Path]::Combine($stage, 'tools\nasm\nasm.exe')
if ((Get-Sha $nasm) -ne $pinned) { Stop-Dist 'tools/nasm/nasm.exe is not the one in tools/nasm/SHA256SUMS' }

if ($Step -ne 'package') {
# ---- the runtime without debug information, which has the paths of this computer
[void][IO.Directory]::CreateDirectory("$stage\runtime")
Push-Location $root
try { & $nasm --reproducible -f win64 -I runtime/ -w-label-redef-late -o "$stage\runtime\runtime.obj" runtime/runtime.asm } finally { Pop-Location }
if ($LASTEXITCODE) { Stop-Dist 'NASM failed on the runtime' }

# ---- every program says the same version
foreach ($p in 'asmora', 'asmorac', 'asmora-lsp', 'asmora-link') {
    $folder = 'bin'
    if ($p -eq 'asmora-link') { $folder = 'tools' }
    $said = (& "$stage\$folder\$p.exe" --version) -join ' '
    if ($said -notmatch "^$p $([regex]::Escape($version))( |$)") { Stop-Dist "$p.exe is not version ${version}: $said" }
}
foreach ($p in $ours.Keys) { if ($ours[$p]) { [AsmoraProgram]::Describe([IO.Path]::Combine($stage, $p.Replace('/', '\')), $version, $ours[$p]) } }

}

# ---- the uninstaller and, further down, the installer: tools/setup/, made by the C# compiler that is
# part of Windows. It writes a time and a random number into a file; both are replaced.
$latin = [Text.Encoding]::GetEncoding(28591)
function New-Window([string]$Name, [string]$To, [string]$Data) {
    $csc = [IO.Path]::Combine([Environment]::GetFolderPath('Windows'), 'Microsoft.NET\Framework64\v4.0.30319\csc.exe')
    if (-not [IO.File]::Exists($csc)) { Stop-Dist "the C# compiler of the .NET Framework is missing: $csc" }
    $work = [IO.Path]::Combine($Out, 'setup')
    [void][IO.Directory]::CreateDirectory($work)
    $all = ''
    foreach ($n in 'common', $Name) {
        $text = [IO.File]::ReadAllText((At "tools/setup/$n.cs")).Replace("`r`n", "`n").Replace('@VERSION@', $version).Replace('AssemblyVersion("0.0.0.0")', "AssemblyVersion(`"$(($version -split '-')[0]).0`")")
        [IO.File]::WriteAllText("$work\$n.cs", $text, $utf8)
        $all += $text
    }
    $more = 'System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Web.Extensions.dll', 'System.IO.Compression.dll' | ForEach-Object { "/reference:$_" }
    $seed = $utf8.GetBytes($all)
    if ($Data) { $more += "/resource:$Data,asmora.zip"; $seed += [IO.File]::ReadAllBytes($Data) }
    $said = & $csc /nologo /noconfig /target:winexe /platform:x64 /optimize+ /debug- /codepage:65001 "/win32icon:$(At 'tools\setup\asmora.ico')" "/win32manifest:$(At 'tools\setup\setup.manifest')" $more "/out:$To" "$work\common.cs" "$work\$Name.cs"
    if ($LASTEXITCODE) { Stop-Dist "$Name.cs: $($said -join "`n")" }
    $bytes = [IO.File]::ReadAllBytes($To)
    $sha = [Security.Cryptography.SHA256]::Create()
    $own = $sha.ComputeHash([byte[]]$seed)
    $sha.Dispose()
    $id = $latin.GetString([Reflection.Assembly]::Load($bytes).ManifestModule.ModuleVersionId.ToByteArray())
    $at = $latin.GetString($bytes).IndexOf($id, [StringComparison]::Ordinal)
    if ($at -lt 0) { Stop-Dist "the number of $To was not found" }
    [Array]::Copy($own, 0, $bytes, $at, 16)
    [Array]::Copy([BitConverter]::GetBytes([uint32]$date.ToUnixTimeSeconds()), 0, $bytes, [BitConverter]::ToInt32($bytes, 60) + 8, 4)
    [IO.File]::WriteAllBytes($To, $bytes)
    [IO.Directory]::Delete($work, $true)
}
if ($Step -ne 'package') { New-Window 'uninstall' "$stage\uninstall.exe" '' }

# ---- nothing of this computer
$files = [IO.Directory]::GetFiles($stage, '*', 'AllDirectories')
$private = @($root, $root.Replace('\', '/'), [Environment]::GetFolderPath('UserProfile'), [Environment]::GetFolderPath('UserProfile').Replace('\', '/')) | Select-Object -Unique
foreach ($f in $files) {
    $text = $latin.GetString([IO.File]::ReadAllBytes($f))
    foreach ($p in $private) { if ($text.IndexOf($p, [StringComparison]::OrdinalIgnoreCase) -ge 0) { Stop-Dist "a path of this computer is in $f" } }
}

# ---- our programs, to be signed or signed; NASM is not ours and stays as it is
if ($Step -eq 'programs') {
    $folder = Reset-Folder 'to-sign'
    foreach ($p in $ours.Keys) { [IO.File]::Copy([IO.Path]::Combine($stage, $p.Replace('/', '\')), [IO.Path]::Combine($folder, [IO.Path]::GetFileName($p))) }
    Write-Output "$($ours.Count) programs to sign: $folder"
    exit 0
}
if ($Step -eq 'package') { foreach ($p in $ours.Keys) { Use-Signed ([IO.Path]::Combine($stage, $p.Replace('/', '\'))) } }

# ---- manifest.json
$names = @($files | ForEach-Object { $_.Substring($stage.Length + 1).Replace('\', '/') })
[Array]::Sort($names, [StringComparer]::Ordinal)
$rows = foreach ($n in $names) {
    $f = [IO.Path]::Combine($stage, $n.Replace('/', '\'))
    "    { `"path`": `"$n`", `"size`": $((New-Object IO.FileInfo $f).Length), `"sha256`": `"$(Get-Sha $f)`" }"
}
$manifest = @"
{
  "name": "asmora",
  "version": "$version",
  "target": "windows-x64",
  "commit": "$commit",
  "commit_date": "$($date.ToString('yyyy-MM-ddTHH:mm:ssZ'))",
  "license": "Apache-2.0 WITH LLVM-exception",
  "assembler": { "name": "NASM", "version": "$(((& $nasm -v) -split ' ')[2])", "license": "BSD-2-Clause", "sha256": "$pinned" },
  "linker": { "name": "asmora-link", "version": "$version" },
  "files": [
$($rows -join ",`n")
  ]
}
"@.Replace("`r`n", "`n") + "`n"
[IO.File]::WriteAllText("$stage\manifest.json", $manifest, $utf8)

# ---- the ZIP file: names in order, one time for all
Add-Type -AssemblyName System.IO.Compression
$stream = [IO.File]::Create($zip)
$archive = New-Object IO.Compression.ZipArchive $stream, ([IO.Compression.ZipArchiveMode]::Create)
foreach ($n in @('manifest.json') + $names) {
    $entry = $archive.CreateEntry("Asmora/$n", [IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = $date
    $bytes = [IO.File]::ReadAllBytes([IO.Path]::Combine($stage, $n.Replace('/', '\')))
    $s = $entry.Open()
    $s.Write($bytes, 0, $bytes.Length)
    $s.Dispose()
}
$archive.Dispose()
$stream.Dispose()
# ---- the installer, with the ZIP file in it
New-Window 'setup' $setup $zip

$text = $latin.GetString([IO.File]::ReadAllBytes($setup))
foreach ($p in $private) { if ($text.IndexOf($p, [StringComparison]::OrdinalIgnoreCase) -ge 0) { Stop-Dist "a path of this computer is in $setup" } }
[IO.File]::WriteAllText($copy, $manifest, $utf8)
if ($Step -eq 'package') { [IO.File]::Copy($setup, [IO.Path]::Combine((Reset-Folder 'to-sign-setup'), [IO.Path]::GetFileName($setup))) }
Write-Output "$($names.Count + 1) files, $([math]::Round((New-Object IO.FileInfo $zip).Length / 1MB, 2)) MB: $zip"
Write-Sums
