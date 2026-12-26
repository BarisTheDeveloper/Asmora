# Puts the programs that were built in this checkout and what belongs to them into a folder
# and a ZIP file (docs/RELEASING.md). tools/make_release.sh does that for a release, from a
# clean clone; the tests use it on what is in build\.
#   powershell -ExecutionPolicy Bypass -File tools/make_dist.ps1 [-Out build\dist] [-Vsix FILE]
# Makes OUT\Astra\, OUT\astra-VERSION-windows-x64.zip, .manifest.json and SHA256SUMS.txt.
# The same programs and sources give the same bytes, whenever and wherever it runs.
param([string]$Out = 'build\dist', [string]$Vsix = '')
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

$stage = [IO.Path]::Combine($Out, 'Astra')
if ([IO.Directory]::Exists($stage)) { [IO.Directory]::Delete($stage, $true) }
[void][IO.Directory]::CreateDirectory($stage)

# ---- files
function Add-File([string]$From, [string]$To) {
    $from = At $From
    if (-not [IO.File]::Exists($from)) { Stop-Dist "missing: $From (docs/RELEASING.md says how to make it)" }
    $file = [IO.Path]::Combine($stage, $To.Replace('/', '\'))
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    if ($To -match '\.(exe|obj|vsix)$') { [IO.File]::WriteAllBytes($file, [IO.File]::ReadAllBytes($from)); return }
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
Add-File 'build/astra.exe' 'bin/astra.exe'
Add-File 'build/self/astrac.exe' 'bin/astrac.exe'
Add-File 'build/self/astra-lsp.exe' 'bin/astra-lsp.exe'
Add-File 'build/self/astra-link.exe' 'tools/astra-link.exe'
Add-File 'tools/nasm/nasm.exe' 'tools/nasm/nasm.exe'
foreach ($n in 'LICENSE', 'LICENSE.zlib', 'COPYING.MinGW-w64-runtime.txt') { Add-File "tools/nasm/$n" "tools/nasm/$n" }
foreach ($n in 'toolchain.conf', 'install.ps1', 'install.cmd', 'uninstall.ps1', 'README.md') { Add-File "tools/dist/$n" $n }
Add-File 'VERSION' 'VERSION'
Add-File 'THIRD_PARTY_NOTICES.md' 'THIRD_PARTY_NOTICES.md'
$licence = 'undecided'
if ([IO.File]::Exists((At 'LICENSE'))) { Add-File 'LICENSE' 'LICENSE'; $licence = 'LICENSE' }
Add-Folder 'std' 'std' '\.ast$'
Add-Folder 'examples' 'examples' '\.(ast|toml|md|txt|expected)$'
foreach ($n in 'INSTALLATION', 'BEGINNER_GUIDE', 'LANGUAGE_SPEC', 'STDLIB', 'PACKAGES', 'EDITOR_SETUP', 'LICENSING') { Add-File "docs/$n.md" "docs/$n.md" }
if ($Vsix) { Add-File $Vsix "editors/astra-language-$version.vsix" }

# ---- the assembler is the one that was checked
$pinned = ([IO.File]::ReadAllText((At 'tools/nasm/SHA256SUMS')) -split '\s+')[0]
$nasm = [IO.Path]::Combine($stage, 'tools\nasm\nasm.exe')
if ((Get-Sha $nasm) -ne $pinned) { Stop-Dist 'tools/nasm/nasm.exe is not the one in tools/nasm/SHA256SUMS' }

# ---- the runtime without debug information, which has the paths of this computer
[void][IO.Directory]::CreateDirectory("$stage\runtime")
Push-Location $root
try { & $nasm --reproducible -f win64 -I runtime/ -w-label-redef-late -o "$stage\runtime\runtime.obj" runtime/runtime.asm } finally { Pop-Location }
if ($LASTEXITCODE) { Stop-Dist 'NASM failed on the runtime' }

# ---- every program says the same version
foreach ($p in 'astra', 'astrac', 'astra-lsp', 'astra-link') {
    $folder = 'bin'
    if ($p -eq 'astra-link') { $folder = 'tools' }
    $said = (& "$stage\$folder\$p.exe" --version) -join ' '
    if ($said -notmatch "^$p $([regex]::Escape($version))( |$)") { Stop-Dist "$p.exe is not version ${version}: $said" }
}

# ---- nothing of this computer
$files = [IO.Directory]::GetFiles($stage, '*', 'AllDirectories')
$latin = [Text.Encoding]::GetEncoding(28591)
$private = @($root, $root.Replace('\', '/'), [Environment]::GetFolderPath('UserProfile'), [Environment]::GetFolderPath('UserProfile').Replace('\', '/')) | Select-Object -Unique
foreach ($f in $files) {
    $text = $latin.GetString([IO.File]::ReadAllBytes($f))
    foreach ($p in $private) { if ($text.IndexOf($p, [StringComparison]::OrdinalIgnoreCase) -ge 0) { Stop-Dist "a path of this computer is in $f" } }
}

# ---- manifest.json
$names = @($files | ForEach-Object { $_.Substring($stage.Length + 1).Replace('\', '/') })
[Array]::Sort($names, [StringComparer]::Ordinal)
$rows = foreach ($n in $names) {
    $f = [IO.Path]::Combine($stage, $n.Replace('/', '\'))
    "    { `"path`": `"$n`", `"size`": $((New-Object IO.FileInfo $f).Length), `"sha256`": `"$(Get-Sha $f)`" }"
}
$manifest = @"
{
  "name": "astra",
  "version": "$version",
  "target": "windows-x64",
  "commit": "$commit",
  "commit_date": "$($date.ToString('yyyy-MM-ddTHH:mm:ssZ'))",
  "license": "$licence",
  "assembler": { "name": "NASM", "version": "$(((& $nasm -v) -split ' ')[2])", "license": "BSD-2-Clause", "sha256": "$pinned" },
  "linker": { "name": "astra-link", "version": "$version" },
  "files": [
$($rows -join ",`n")
  ]
}
"@.Replace("`r`n", "`n") + "`n"
[IO.File]::WriteAllText("$stage\manifest.json", $manifest, $utf8)

# ---- the ZIP file: names in order, one time for all
Add-Type -AssemblyName System.IO.Compression
$zip = [IO.Path]::Combine($Out, "astra-$version-windows-x64.zip")
$stream = [IO.File]::Create($zip)
$archive = New-Object IO.Compression.ZipArchive $stream, ([IO.Compression.ZipArchiveMode]::Create)
foreach ($n in @('manifest.json') + $names) {
    $entry = $archive.CreateEntry("Astra/$n", [IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = $date
    $bytes = [IO.File]::ReadAllBytes([IO.Path]::Combine($stage, $n.Replace('/', '\')))
    $s = $entry.Open()
    $s.Write($bytes, 0, $bytes.Length)
    $s.Dispose()
}
$archive.Dispose()
$stream.Dispose()
$copy = [IO.Path]::Combine($Out, "astra-$version-windows-x64.manifest.json")
[IO.File]::WriteAllText($copy, $manifest, $utf8)
$sums = foreach ($f in $zip, $copy) { "$(Get-Sha $f) *$([IO.Path]::GetFileName($f))" }
[IO.File]::WriteAllText([IO.Path]::Combine($Out, 'SHA256SUMS.txt'), ($sums -join "`n") + "`n", $utf8)
Write-Output "$($names.Count + 1) files, $([math]::Round((New-Object IO.FileInfo $zip).Length / 1MB, 2)) MB: $zip"
$sums
if ($licence -eq 'undecided') { Write-Output 'note: Astra has no licence yet (docs/LICENSING.md): not for the public' }
