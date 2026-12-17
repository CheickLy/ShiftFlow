# Convenience launcher for this prepared Windows workspace only.
$ErrorActionPreference = 'Stop'
$work = (Resolve-Path "$PSScriptRoot/../../work").Path
$pg = "$work/db/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe"
$env:PYTHONPATH = "$work/deps"
$env:DATABASE_URL = 'postgresql+psycopg://shift@127.0.0.1:55462/postgres'
$env:APP_ENV = 'development'
$api = $null
$started = $false
Push-Location $PSScriptRoot
try {
  & $pg -D "$work/data" status
  if ($LASTEXITCODE -ne 0) {
    & $pg -D "$work/data" -l "$work/pg.log" -o "-p 55462 -h 127.0.0.1" start
    if ($LASTEXITCODE) { throw 'Database startup failed' }
    $started = $true
  }
  Push-Location backend
  try {
    python -m alembic upgrade head
    if ($LASTEXITCODE) { throw 'Database migration failed' }
    python seed.py
    if ($LASTEXITCODE) { throw 'Seed failed' }
    $api = Start-Process -WindowStyle Hidden -FilePath (Get-Command python).Source -ArgumentList '-m','uvicorn','main:app','--port','8061' -PassThru
  } finally { Pop-Location }
  Set-Location frontend
  npm.cmd run dev -- --port 5167 --strictPort
} finally {
  if ($api -and !$api.HasExited) { Stop-Process -Id $api.Id }
  if ($started) { & $pg -D "$work/data" stop }
  Pop-Location
}
