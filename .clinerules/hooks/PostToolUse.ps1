# PostToolUse Hook: Monorepo Build Gate (npx pnpm -r build)
$contextMod = ""

try {
    $rawInput = [Console]::In.ReadToEnd()
    if ($rawInput) {
        $payload = $rawInput | ConvertFrom-Json
        $toolName = $payload.postToolUse.toolName
        $filePath = $payload.postToolUse.parameters.path

        # Nur bei Code-/Config-Änderungen triggern
        if (($toolName -in @("write_to_file", "replace_in_file")) -and ($filePath -match "\.(tsx?|jsx?|json)$")) {
            $buildOutput = npx pnpm -r build 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) {
                # Die letzten 20 Zeilen nehmen (da stehen bei Vite/tsc die eigentlichen Fehler)
                $lines = $buildOutput -split "`r?`n"
                $tailErrors = ($lines | Select-Object -Last 20) -join "`n"
                $contextMod = "BUILD GATE FAILED (`npx pnpm -r build`) after editing $filePath. Fix these errors before proceeding:`n$tailErrors"
            }
        }
    }
} catch {
    # Hook-Fehler sollen den Agenten nicht blockieren
}

@{
    cancel = $false
    contextModification = $contextMod
    errorMessage = ""
} | ConvertTo-Json -Compress