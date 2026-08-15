param(
  [string]$Account = "summer0701",
  [string]$RemoteName = "origin",
  [switch]$SkipRemoteCheck,
  [switch]$KeepProxy,
  [switch]$ResetStoredAccount
)

$ErrorActionPreference = "Stop"

function Test-CommandExists {
  param([Parameter(Mandatory = $true)][string]$CommandName)

  return $null -ne (Get-Command $CommandName -ErrorAction SilentlyContinue)
}

function Clear-InvalidLoopbackProxy {
  if ($KeepProxy) {
    return
  }

  $clearedProxyVariables = @()
  foreach ($proxyVariable in @("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY")) {
    $proxyValue = [Environment]::GetEnvironmentVariable($proxyVariable, "Process")

    if ($proxyValue -match "^https?://(127\.0\.0\.1|localhost):9/?$") {
      Remove-Item "Env:$proxyVariable"
      $clearedProxyVariables += $proxyVariable
    }
  }

  if ($clearedProxyVariables.Count -gt 0) {
    Write-Host "동작하지 않는 로컬 프록시를 이번 로그인 과정에서만 해제했습니다: $($clearedProxyVariables -join ', ')"
  }
}

if (-not (Test-CommandExists -CommandName "gh")) {
  throw "GitHub CLI(gh)를 찾을 수 없습니다. https://cli.github.com/ 에서 설치한 뒤 다시 실행하세요."
}

Clear-InvalidLoopbackProxy

$remoteUrl = git remote get-url $RemoteName 2>$null
if (-not $remoteUrl) {
  throw "'$RemoteName' 원격 저장소를 찾을 수 없습니다. 이 저장소 루트에서 실행하세요."
}

Write-Host "GitHub 브라우저 로그인을 시작합니다."
Write-Host "  account = $Account"
Write-Host "  remote  = $remoteUrl"
Write-Host ""
Write-Host "브라우저에서 '$Account' 계정으로 로그인하고 권한을 승인하세요."

# GitHub CLI에 같은 계정의 만료된 토큰이 남아 있으면 새 웹 인증이
# 해당 토큰을 재사용할 수 있습니다. 요청했을 때 해당 계정만 제거합니다.
if ($ResetStoredAccount) {
  Write-Host "'$Account'의 저장된 GitHub CLI 토큰을 제거합니다."
  gh auth logout --hostname github.com --user $Account 2>$null
}

# 기존에 저장된 토큰이 만료된 경우에도 새 웹 인증을 시작합니다.
gh auth login --hostname github.com --git-protocol https --web
if ($LASTEXITCODE -ne 0) {
  throw "GitHub 로그인에 실패했습니다."
}

gh auth switch --hostname github.com --user $Account
if ($LASTEXITCODE -ne 0) {
  throw "'$Account' 계정을 활성 GitHub CLI 계정으로 전환하지 못했습니다. 브라우저 로그인 때 같은 계정을 선택했는지 확인하세요."
}

gh auth setup-git --hostname github.com
if ($LASTEXITCODE -ne 0) {
  throw "Git이 GitHub CLI 자격 증명을 사용하도록 설정하지 못했습니다."
}

git config --local "credential.https://github.com.useHttpPath" true

Write-Host ""
Write-Host "GitHub 인증이 완료되었습니다."
gh auth status --hostname github.com

if ($SkipRemoteCheck) {
  exit 0
}

Write-Host ""
Write-Host "원격 저장소 쓰기 권한을 확인합니다..."
git ls-remote --exit-code $RemoteName HEAD | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "원격 저장소 인증 확인에 실패했습니다. GitHub 계정의 저장소 접근 권한을 확인하세요."
}

Write-Host "원격 저장소 인증 확인이 완료되었습니다. 이제 git push를 사용할 수 있습니다."
