@echo off
setlocal
set "CA=%~dp0certs\ca.crt"
if not exist "%CA%" (
  echo Eloszor inditsd el egyszer a szervert ^(start.bat^), hogy letrejojjon a certs\ca.crt fajl.
  pause
  exit /b 1
)
echo PartiMania helyi tanusitvany telepitese a felhasznaloi megbizhato gyoker-tanusitvanyok koze...
certutil -user -addstore -f "Root" "%CA%"
if errorlevel 1 (
  echo Nem sikerult. Probald rendszergazdakent, vagy telepitsd kezzel a certs\ca.crt fajlt.
  pause
  exit /b 1
)
echo Kesz! Inditsd ujra a bongeszot ^(Chrome / Edge^), es nyisd meg a jatekot.
pause
