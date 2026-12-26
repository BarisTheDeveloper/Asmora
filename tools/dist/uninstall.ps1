# Removes the Asmora that this file belongs to: its files and its entry in the user's PATH.
# Files that you changed or added stay, and so do the packages that Asmora downloaded
# (docs\INSTALLATION.md says where they are).
#   uninstall.ps1 [-KeepPath]
# uninstall.exe does the same with a window, and also for an Asmora that is there for all users.
# -PathKey and -AppKey are for tests: registry keys below HKEY_CURRENT_USER.
param([switch]$KeepPath, [string]$PathKey = 'Environment', [string]$AppKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\Asmora')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
$list = [IO.Path]::Combine($root, 'manifest.json')
$m = $null
if ([IO.File]::Exists($list)) { try { $m = [IO.File]::ReadAllText($list) | ConvertFrom-Json } catch { } }
if (-not $m -or $m.name -ne 'asmora' -or @($m.files | Where-Object { $_.path -match '(^|/)\.\.?(/|$)|[:\\]|^/' }).Count) {
    [Console]::Error.WriteLine("error: there is no Asmora here, or its manifest.json is damaged: $root")
    exit 1
}
# the entry in the list of installed apps, which the installer made, if it is about this folder
function Test-Entry($Hive) {
    $key = $Hive.OpenSubKey($AppKey)
    if (-not $key) { return $false }
    try { return ([string]$key.GetValue('InstallLocation', '')).TrimEnd('\') -eq $root } finally { $key.Close() }
}
if (Test-Entry ([Microsoft.Win32.Registry]::LocalMachine)) { [Console]::Error.WriteLine("error: this Asmora is for all users: start $root\uninstall.exe"); exit 1 }
foreach ($f in $m.files) {              # before anything is changed
    $file = [IO.Path]::Combine($root, $f.path.Replace('/', '\'))
    if ($file -match '\.exe$' -and [IO.File]::Exists($file)) {
        try { [IO.File]::Open($file, 'Open', 'ReadWrite', 'None').Dispose() }
        catch { [Console]::Error.WriteLine("error: this program is running (close editors that use Asmora): $file"); exit 1 }
    }
}
Set-Location ([IO.Path]::GetDirectoryName($root))
$sha = [Security.Cryptography.SHA256]::Create()
$kept = @()
$dirs = @{}
foreach ($f in $m.files) {
    $file = [IO.Path]::Combine($root, $f.path.Replace('/', '\'))
    for ($d = [IO.Path]::GetDirectoryName($file); $d.Length -gt $root.Length; $d = [IO.Path]::GetDirectoryName($d)) { $dirs[$d] = 1 }
    if (-not [IO.File]::Exists($file)) { continue }
    if (([BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($file))) -replace '-', '').ToLower() -ne $f.sha256) { $kept += $file; continue }
    [IO.File]::Delete($file)
}
[IO.File]::Delete($list)
foreach ($d in (@($dirs.Keys | Sort-Object { $_.Length } -Descending) + $root)) {
    try { if ([IO.Directory]::GetFileSystemEntries($d).Count -eq 0) { [IO.Directory]::Delete($d) } } catch { }
}
if (-not $KeepPath) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($PathKey, $true)
    if ($key) {
        $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
        $bin = "$root\bin".ToLower()
        $rest = @($path.Split(';') | Where-Object { [Environment]::ExpandEnvironmentVariables($_.Trim().Trim('"')).TrimEnd('\').ToLower() -ne $bin }) -join ';'
        if ($rest -ne $path) {
            $key.SetValue('Path', $rest, $key.GetValueKind('Path'))
            [Environment]::SetEnvironmentVariable('ASMORA_INSTALL_NOTICE', $null, 'User')
            Write-Output "Taken out of the PATH of this user: $root\bin"
        }
        $key.Close()
    }
}
if (Test-Entry ([Microsoft.Win32.Registry]::CurrentUser)) { [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree($AppKey) }
Write-Output "Asmora $($m.version) was removed from $root"
if ($kept.Count) { Write-Output 'These files were changed and stay:'; $kept | ForEach-Object { Write-Output "  $_" } }
