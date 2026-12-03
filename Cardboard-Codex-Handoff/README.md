# Install the Cardboard Codex handoff

1. Extract this ZIP into a separate folder. Keep the existing Cardboard checkout for source and Git history.
2. In VS Code PowerShell, open the extracted folder and run:

```powershell
.\Install-Handoff.ps1 -Repository 'C:\save\Cardboard'
```

The installer checks the destination before copying. If the repository already has root agent guidance, it preserves that file and installs the proposed guidance as `docs/handoff/AGENTS-GUIDANCE.md` for manual review. If a handoff document differs from a file already at its destination, the installer stops so you can reconcile the two versions. When reviewing suggested guidance from its alternate location, keep the root-relative Markdown link when incorporating it into root guidance.

From the repository, verify the current branch and working tree. Continue on the existing `dev` branch and preserve current changes. Confirm the CLI is available with `codex --version`.

```powershell
cd C:\save\Cardboard
git branch --show-current
git status --short --branch
codex --version
codex "Read AGENTS.md and docs/handoff/SESSION-HANDOFF.md. Review the current implementation and continue from the Clerk OAuth redirect URI mismatch."
```

The session handoff records the OAuth blocker and the work that still needs verification.
