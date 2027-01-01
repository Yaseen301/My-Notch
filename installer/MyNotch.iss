; My Notch — Zero-Configuration Windows 11 Installer (Inno Setup 6)
; Installs per-user (no Admin prompt required), creates shortcuts, optional auto-start, and launches immediately.

#define MyAppName "My Notch"
#define MyAppVersion "1.2.0"
#define MyAppPublisher "Yaseen301"
#define MyAppURL "https://github.com/Yaseen301/My-Notch"
#define MyAppExeName "Notch.exe"

#ifndef SourceDir
  #define SourceDir "..\..\Notch"
#endif

#ifndef OutputDir
  #define OutputDir "..\dist"
#endif

[Setup]
AppId={{8D4F6C2B-9A3E-4B1F-A7C2-5E19D8B304F1}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
DisableWelcomePage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19041
OutputDir={#OutputDir}
OutputBaseFilename=My-Notch-Setup
SetupIconFile={#SourceDir}\resources\app\Notch.ico
UninstallDisplayIcon={app}\resources\app\Notch.ico
UninstallDisplayName={#MyAppName}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
Uninstallable=not PortableUpdate
AllowNoIcons=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &Desktop shortcut"; GroupDescription: "Setup options:"
Name: "startup"; Description: "&Start My Notch automatically when Windows starts"; GroupDescription: "Setup options:"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\resources\app\Notch.ico"; Comment: "Dynamic top-edge workspace for Windows 11"; Check: not Updating
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\resources\app\Notch.ico"; Comment: "Dynamic top-edge workspace for Windows 11"; Tasks: desktopicon; Check: not Updating

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "My Notch"; ValueData: """{app}\{#MyAppExeName}"""; Flags: uninsdeletevalue; Tasks: startup; Check: not Updating

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName} now"; Flags: nowait postinstall skipifsilent
Filename: "{app}\{#MyAppExeName}"; Flags: nowait skipifnotsilent; Check: Updating

[Code]
function Updating: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:NOTCHUPDATE|}') <> '');
end;

function PortableUpdate: Boolean;
begin
  Result := Updating and (ExpandConstant('{param:PORTABLE|0}') = '1');
end;

procedure InitializeWizard;
begin
  if not Updating and FileExists(AddBackslash(WizardDirValue) + '{#MyAppExeName}') then
  begin
    if RegValueExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'My Notch') then
      WizardSelectTasks('startup')
    else
      WizardSelectTasks('!startup');
  end;
end;

function OpenProcess(Access: LongWord; Inherit: Boolean; PID: LongWord): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(Handle: THandle; Timeout: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Process: THandle;
begin
  Result := '';
  if not Updating then Exit;
  if not FileExists(ExpandConstant('{app}\{#MyAppExeName}')) then
  begin
    Result := 'My Notch was not found in this folder.';
    Exit;
  end;
  Process := OpenProcess($100000, False, StrToIntDef(ExpandConstant('{param:NOTCHUPDATE|0}'), 0));
  if Process <> 0 then
  begin
    if WaitForSingleObject(Process, 30000) <> 0 then
      Result := 'Close My Notch before updating.';
    CloseHandle(Process);
  end;
end;
