<#
.SYNOPSIS
PowerShell runner for standalone skill repository api-circuit-breaker-bulkhead.
#>
[CmdletBinding()]
param(
    [ValidateSet('Info', 'Checklist', 'Template', 'Validate', 'InstallLocal')]
    [string]$Mode = 'Info',
    [string]$Path = '',
    [string]$TargetDir = '.agents/skills/api-circuit-breaker-bulkhead'
)

$ErrorActionPreference = 'Stop'
$SkillId = '043'
$SkillSlug = 'api-circuit-breaker-bulkhead'
$RepoUrl = 'https://github.com/vbc-official/api-circuit-breaker-bulkhead.git'

$RequiredInputs = @(
    @{ Field = 'Downstream Dependencies'; Detail = 'List of external APIs/internal services, their SLAs, and criticality (critical vs degradable).' },
    @{ Field = 'Timeout & Retry Budgets'; Detail = 'P99 latency targets, max timeout per hop, and whether the call is safe to retry.' },
    @{ Field = 'Breaker Thresholds'; Detail = 'Failure rate/count window, open duration, and half-open probe count.' },
    @{ Field = 'Fallback Strategy'; Detail = 'Stale cache return, default response, async queue deferral, or fast 503.' }
)
$Checklist = @(
    'Per-dependency HTTP clients with explicit connect/read/total timeouts.',
    'Bulkhead concurrency limits isolating slow dependencies.',
    'Circuit breaker configured to ignore 4xx and emit state-change metrics.',
    'Chaos/fault-injection tests proving unrelated endpoints remain healthy during downstream hangs.'
)

switch ($Mode) {
    'Info' {
        [PSCustomObject]@{
            Id = $SkillId
            Slug = $SkillSlug
            Title = 'Resilience Patterns with Timeouts, Circuit Breakers, and Bulkheads'
            Category = 'Backend & API Architecture'
            RequiredInputs = $RequiredInputs.Count
            ChecklistItems = $Checklist.Count
            CloneCommand = "git clone $RepoUrl $TargetDir"
        } | Format-List
    }
    'Checklist' {
        for ($i = 0; $i -lt $Checklist.Count; $i++) {
            Write-Output ("{0}. [ ] {1}" -f ($i + 1), $Checklist[$i])
        }
    }
    'Template' {
        $outPath = if ($Path) { $Path } else { "$SkillSlug-input.json" }
        $tpl = [ordered]@{}
        foreach ($item in $RequiredInputs) { $tpl[$item.Field] = '' }
        $tpl | ConvertTo-Json -Depth 4 | Set-Content -Path $outPath -Encoding UTF8
        Write-Output "Created template at $outPath"
    }
    'Validate' {
        if (-not $Path -or -not (Test-Path $Path)) { throw "Provide an existing JSON file via -Path." }
        $payload = Get-Content -Path $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        $missing = @()
        $present = @()
        foreach ($item in $RequiredInputs) {
            $f = $item.Field
            $val = $payload.$f
            if ($null -eq $val -or [string]::IsNullOrWhiteSpace([string]$val)) { $missing += $f } else { $present += $f }
        }
        [PSCustomObject]@{ Skill = $SkillSlug; Ready = ($missing.Count -eq 0); Present = $present; Missing = $missing } | ConvertTo-Json -Depth 4
        if ($missing.Count -gt 0) { exit 2 }
    }
    'InstallLocal' {
        git clone $RepoUrl $TargetDir
    }
}
