# Host-side companion of diag/06-jitter.sh, run in PowerShell on the Windows laptop.
# Tells whether VirtualBox runs the VM on VT-x/AMD-V directly or in NEM mode on top of Hyper-V,
# which is slower and wakes the VM up late from timers (and so delays ns-3 in realtime mode).
$hv = (Get-CimInstance Win32_ComputerSystem).HypervisorPresent
"Hyper-V aktif di Windows : $hv"
$dir = $env:VBOX_MSI_INSTALL_PATH
if (-not $dir) { $dir = (Get-ItemProperty 'HKLM:\SOFTWARE\Oracle\VirtualBox' -ErrorAction SilentlyContinue).InstallDir }
$vb = Join-Path $dir 'VBoxManage.exe'
$name = ((& $vb list runningvms) | Select-Object -First 1) -replace '^"(.+)".*$', '$1'
if (-not $name) { "Tidak ada VM VirtualBox yang sedang jalan."; exit 1 }
$cfg = ((& $vb showvminfo $name --machinereadable | Select-String '^CfgFile=').Line -replace '^CfgFile="(.*)"$', '$1') -replace '\\\\', '\'
$log = Join-Path (Split-Path $cfg) 'Logs\VBox.log'
$nem = Select-String -Path $log -Pattern 'fall back to NEM' -Quiet
"VM                       : $name"
"Mode eksekusi VirtualBox : $(if ($nem) { 'NEM di atas Hyper-V (lambat, timer VM telat)' } else { 'VT-x/AMD-V langsung (normal)' })"
"Log                      : $log"
