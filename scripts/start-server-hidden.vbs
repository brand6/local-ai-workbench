' Hidden launcher for the Local AI Workbench web server.
' Starts the built server (dist/server/server/index.js) without a console window,
' waits until it answers on http://127.0.0.1:3987, then opens the default browser.
' Optional first argument: port (defaults to 3987) or "quiet".
' Optional second argument: "quiet" (do not open the browser; used by the watchdog task).
' Registered by scripts/autostart.ps1; can also be run directly by double-clicking.
'
' Node stdout/stderr are appended to %LOCALAPPDATA%\local-ai-workbench\logs\server.log
' so a crash leaves a stack trace instead of disappearing silently.

Option Explicit

Const DEFAULT_PORT = 3987
Const WAIT_STEPS = 60   ' 60 * 500 ms = 30 s
Const SLEEP_MS = 500
Const LOG_MAX_BYTES = 5242880

Dim fso, shell, scriptDir, repoRoot, port, url, entryPath, nodeExe, step
Dim quiet, logDir, logPath, cmdLine

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
repoRoot = fso.GetParentFolderName(scriptDir)

port = DEFAULT_PORT
quiet = False
If WScript.Arguments.Count > 0 Then
  If IsNumeric(WScript.Arguments(0)) Then
    port = CInt(WScript.Arguments(0))
  ElseIf LCase(WScript.Arguments(0)) = "quiet" Then
    quiet = True
  End If
End If
If WScript.Arguments.Count > 1 Then
  If LCase(WScript.Arguments(1)) = "quiet" Then quiet = True
End If

url = "http://127.0.0.1:" & port

entryPath = fso.BuildPath(repoRoot, "dist\server\server\index.js")
If Not fso.FileExists(entryPath) Then
  ' Nothing to start: run "npm run build" first.
  WScript.Quit 1
End If

' An instance is already serving (manual start, previous run): nothing to do.
' The logon task still opens the UI; the watchdog stays silent.
If ServerIsUp() Then
  If Not quiet Then OpenBrowser()
  WScript.Quit 0
End If

nodeExe = FindNode()
If Len(nodeExe) = 0 Then
  ' Node.js is not on PATH: nothing sensible to launch.
  WScript.Quit 1
End If

logDir = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\local-ai-workbench\logs")
EnsureFolder logDir
logPath = fso.BuildPath(logDir, "server.log")
RotateLog logPath

shell.CurrentDirectory = repoRoot
cmdLine = "cmd /c echo [%DATE% %TIME%] starting server " & Quote(entryPath) & " >> " & Quote(logPath) & _
          " & " & Quote(nodeExe) & " " & Quote(entryPath) & " >> " & Quote(logPath) & " 2>&1"
shell.Run cmdLine, 0, False

' The watchdog only needs the process to be up; it does not wait or open a browser.
If quiet Then WScript.Quit 0

For step = 1 To WAIT_STEPS
  If ServerIsUp() Then Exit For
  WScript.Sleep SLEEP_MS
Next

If ServerIsUp() Then OpenBrowser()

WScript.Quit 0

Sub OpenBrowser()
  ' Open through a detached cmd so a slow browser hand-off cannot keep this script (and
  ' therefore the scheduled task) alive; window style 0 hides only the cmd window itself.
  shell.Run "cmd /c start """" """ & url & """", 0, False
End Sub

Sub EnsureFolder(path)
  Dim parent

  If Len(path) = 0 Then Exit Sub
  If fso.FolderExists(path) Then Exit Sub

  parent = fso.GetParentFolderName(path)
  If Len(parent) > 0 And Not fso.FolderExists(parent) Then EnsureFolder parent
  fso.CreateFolder path
End Sub

Sub RotateLog(path)
  Dim file, backup

  If Not fso.FileExists(path) Then Exit Sub
  Set file = fso.GetFile(path)
  If file.Size < LOG_MAX_BYTES Then Exit Sub

  backup = path & ".1"
  If fso.FileExists(backup) Then fso.DeleteFile backup, True
  file.Move backup
End Sub

Function Quote(value)
  Quote = """" & value & """"
End Function

Function FindNode()
  Dim pathEnv, dirs, index, candidate, fallbacks

  FindNode = ""

  pathEnv = shell.ExpandEnvironmentStrings("%PATH%")
  dirs = Split(pathEnv, ";")
  For index = 0 To UBound(dirs)
    candidate = Trim(dirs(index))
    If Len(candidate) > 0 Then
      candidate = fso.BuildPath(candidate, "node.exe")
      If fso.FileExists(candidate) Then
        FindNode = candidate
        Exit Function
      End If
    End If
  Next

  fallbacks = Array( _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe"), _
    shell.ExpandEnvironmentStrings("%NVM_SYMLINK%\node.exe"))
  For index = 0 To UBound(fallbacks)
    If fso.FileExists(fallbacks(index)) Then
      FindNode = fallbacks(index)
      Exit Function
    End If
  Next
End Function

Function ServerIsUp()
  Dim http

  ServerIsUp = False

  ' ServerXMLHTTP (unlike XMLHTTP) honours setTimeouts, so a half-initialised server
  ' cannot block this launcher forever.
  On Error Resume Next
  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  If Err.Number <> 0 Then
    Err.Clear
    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
  End If
  If Err.Number <> 0 Then
    Err.Clear
    On Error GoTo 0
    Exit Function
  End If

  http.setTimeouts 1000, 1000, 2000, 2000
  http.open "GET", url & "/", False
  http.send
  If Err.Number = 0 Then
    If http.Status >= 200 And http.Status < 500 Then ServerIsUp = True
  End If
  Err.Clear
  On Error GoTo 0
End Function
