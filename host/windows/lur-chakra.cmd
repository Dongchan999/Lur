@echo off
rem Lur on Windows' own JavaScript engine (Chakra), without Node.js.
rem   lur-chakra.cmd --root <folder> [--plugins folder] [--memory <folder>] ...
rem Builds LurHost.exe next to this file the first time (with the C# compiler that ships
rem with the .NET Framework), then runs it. Only stderr is used for messages, because
rem stdout carries the MCP messages.
rem Not run yet: written on Linux, never run on Windows. See README.md.
setlocal
set "HERE=%~dp0"
set "EXE=%HERE%LurHost.exe"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%EXE%" (
  if not exist "%CSC%" ( echo lur: the .NET Framework C# compiler was not found. 1>&2 & exit /b 3 )
  "%CSC%" /nologo /optimize /platform:x64 /out:"%EXE%" "%HERE%LurHost.cs" 1>&2
  if errorlevel 1 ( echo lur: LurHost.cs did not compile. 1>&2 & exit /b 3 )
)
"%EXE%" "%HERE%..\.." %*
exit /b %errorlevel%
