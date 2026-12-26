# Installs Asmora for the current user: copies this folder and puts its bin folder into the
# user's PATH. No administrator rights; nothing outside the folder and that one PATH entry
# is changed. docs\INSTALLATION.md.
#   install.ps1                      to %LOCALAPPDATA%\Programs\Asmora
#   install.ps1 -To "D:\Tools\Asmora" somewhere else
#   install.ps1 -NoPath              leave PATH alone
#   install.ps1 -Verify              only check that no file is missing or damaged
# -PathKey is for tests: the registry key below HKEY_CURRENT_USER with the PATH.
param([string]$To = '', [switch]$NoPath, [switch]$Verify, [string]$PathKey = 'Environment')
$ErrorActionPreference = 'Stop'

function Stop-Install([string]$Text) { [Console]::Error.WriteLine("error: $Text"); exit 1 }

# the list of files of an Asmora folder, or $null if it is none
function Read-Manifest([string]$Folder) {
    $file = [IO.Path]::Combine($Folder, 'manifest.json')
    if (-not [IO.File]::Exists($file)) { return $null }
    try { $m = [IO.File]::ReadAllText($file) | ConvertFrom-Json } catch { return $null }
    if ($m.name -ne 'asmora' -or -not $m.files) { return $null }
    foreach ($f in $m.files) {          # it says what is deleted: only files inside the folder
        if ($f.path -match '(^|/)\.\.?(/|$)|[:\\]|^/' ) { return $null }
    }
    return $m
}

function Get-FileSha256([string]$File) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $s = [IO.File]::OpenRead($File)
    try { return ([BitConverter]::ToString($sha.ComputeHash($s)) -replace '-', '').ToLower() } finally { $s.Dispose(); $sha.Dispose() }
}

function Get-PathForm([string]$Entry) { return [Environment]::ExpandEnvironmentVariables($Entry.Trim().Trim('"')).TrimEnd('\').ToLower() }

$from = [IO.Path]::GetFullPath($PSScriptRoot)
$new = Read-Manifest $from
if (-not $new) { Stop-Install "manifest.json is missing or damaged; extract the whole ZIP file again" }
$bad = @()
foreach ($f in $new.files) {
    $file = [IO.Path]::Combine($from, $f.path.Replace('/', '\'))
    if (-not [IO.File]::Exists($file)) { $bad += "missing: $($f.path)" }
    elseif ((Get-FileSha256 $file) -ne $f.sha256) { $bad += "changed: $($f.path)" }
}
if ($bad.Count) {
    $bad | ForEach-Object { [Console]::Error.WriteLine("  $_") }
    Stop-Install "$($bad.Count) of $($new.files.Count) files are not as released; extract the ZIP file again"
}
Write-Output "Asmora $($new.version): all $($new.files.Count) files are as released"
if ($Verify) { exit 0 }

if ($To -eq '') { $To = [IO.Path]::Combine([Environment]::GetFolderPath('LocalApplicationData'), 'Programs\Asmora') }
if (-not [IO.Path]::IsPathRooted($To)) { $To = [IO.Path]::Combine((Get-Location).ProviderPath, $To) }
$To = [IO.Path]::GetFullPath($To).TrimEnd('\')
if ($To -ne $from.TrimEnd('\')) {
    if (($To + '\').StartsWith($from.TrimEnd('\') + '\', 'OrdinalIgnoreCase')) { Stop-Install "that is inside the folder to install from: $To" }
    if ([IO.File]::Exists($To)) { Stop-Install "that is a file: $To" }
    $old = $null
    if ([IO.Directory]::Exists($To) -and [IO.Directory]::GetFileSystemEntries($To).Count -gt 0) {
        $old = Read-Manifest $To
        if (-not $old) { Stop-Install "this folder has other files in it, and no Asmora: $To" }
        $mine = @{}
        foreach ($f in $old.files) { $mine[$f.path.ToLower()] = 1 }
        foreach ($f in $new.files) {
            if (-not $mine[$f.path.ToLower()] -and (Test-Path -LiteralPath ([IO.Path]::Combine($To, $f.path.Replace('/', '\'))))) {
                Stop-Install "this file is not from Asmora and would be overwritten: $([IO.Path]::Combine($To, $f.path.Replace('/', '\')))"
            }
        }
        foreach ($f in $old.files) {    # before anything is changed
            $file = [IO.Path]::Combine($To, $f.path.Replace('/', '\'))
            if ($file -match '\.exe$' -and [IO.File]::Exists($file)) {
                try { [IO.File]::Open($file, 'Open', 'ReadWrite', 'None').Dispose() }
                catch { Stop-Install "this program is running or cannot be replaced (close editors that use Asmora): $file" }
            }
        }
        Write-Output "Replacing Asmora $($old.version) in $To"
        foreach ($f in $old.files) {
            $file = [IO.Path]::Combine($To, $f.path.Replace('/', '\'))
            if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }
        }
    } else { Write-Output "Installing Asmora $($new.version) to $To" }
    foreach ($f in $new.files) {
        $file = [IO.Path]::Combine($To, $f.path.Replace('/', '\'))
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
        [IO.File]::Copy([IO.Path]::Combine($from, $f.path.Replace('/', '\')), $file, $false)
    }
    [IO.File]::Copy([IO.Path]::Combine($from, 'manifest.json'), [IO.Path]::Combine($To, 'manifest.json'), $true)
    if ($old) {                         # folders that only the old version had
        foreach ($d in ($old.files | ForEach-Object { [IO.Path]::GetDirectoryName($_.path) } | Sort-Object -Unique -Descending)) {
            $dir = [IO.Path]::Combine($To, $d)
            if ($d -and [IO.Directory]::Exists($dir) -and [IO.Directory]::GetFileSystemEntries($dir).Count -eq 0) { [IO.Directory]::Delete($dir) }
        }
    }
}

$bin = "$To\bin"
if ($NoPath) { Write-Output "PATH was not changed. The programs are in $bin" }
else {
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($PathKey)
    try {
        # as it is written, with %NAMES% in it, and written back as the same kind of value
        $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
        $kind = [Microsoft.Win32.RegistryValueKind]::ExpandString
        if ($key.GetValueNames() -contains 'Path') { $kind = $key.GetValueKind('Path') }
        $there = @($path.Split(';') | Where-Object { $_.Trim() -and (Get-PathForm $_) -eq $bin.ToLower() })
        if ($there.Count) { Write-Output "PATH of this user already has $bin" }
        else {
            $sep = ''
            if ($path -and -not $path.EndsWith(';')) { $sep = ';' }
            $key.SetValue('Path', $path + $sep + $bin, $kind)
            # tells the programs that are running, Explorer above all
            [Environment]::SetEnvironmentVariable('ASMORA_INSTALL_NOTICE', $null, 'User')
            Write-Output "Added to the PATH of this user: $bin"
        }
    } finally { $key.Close() }
}
Write-Output ''
Write-Output 'Open a new terminal and try:'
Write-Output '  asmora --version'
Write-Output '  asmora new hello'
Write-Output '  asmora run hello'
