---
name: idiotproof-instructions
description: Writes zero-friction manual step-by-step instructions when an agent hits a human-only wall (OAuth consent, billing, 2FA, API token creation, DNS, or SaaS admin clicks). Enforces direct clickable URLs with 1-line UI fallbacks, per-step time estimates, single-action steps, OS/shell-native commands, gitignored file handoff for secrets instead of chat, and an explicit resume trigger.
---

# Idiotproof Manual Instructions for Human Handoffs

Use this skill whenever the agent is blocked by an action only a human can complete in a browser, terminal, or hardware authenticator (2FA/WebAuthn, OAuth consent, root API token creation, billing plan approval, DNS registrar changes, or a SaaS dashboard toggle with no API).

The goal: the user clicks one link, completes the action without hunting through menus or reading essays, never leaks secrets into the chat history, and hands control back to the agent with a single word.

## Pre-Flight Checks (Before Writing a Single Step)

1. **Exhaust automation first**: If a CLI (`gh`, `gcloud`, `aws`, `stripe`, `vercel`, `wrangler`), API, or MCP tool can perform the task, do it yourself. Only write manual instructions for steps that strictly require human presence or privileges the agent does not have.
2. **Verify exact UI labels**: Check official docs or the codebase first so every button, tab, and field name matches the real UI in its original language. Never guess menu paths.
3. **Verify secret ignore rules**: Before asking the user to save a token, password, or key to a local file (for example `.tmp/<service>.env` or `.env.local`), run `git check-ignore -v <path>` (or add the pattern to `.gitignore` first) so the secret can never be committed.

## 10 Hard Rules

1. **Clickable direct URL, never a menu trail**: Give the deepest direct URL (`https://...`) so one click opens the exact target screen. Add a 1-line italic fallback right below it (`*(If the link lands on the home screen: Left sidebar -> Settings -> API Tokens)*`).
2. **Realistic time estimate on every step**: Put `(30 s)`, `(1 min)`, `(2 min)` in the step header and a **Total time** sum at the bottom.
3. **Minimal text**: 1 step = 1 imperative sentence. If context changes how the user acts, put at most a 1-line blockquote (`> ...`) at the very top. Skip "why" explanations.
4. **Never paste secrets into the chat**: Instruct the user to paste tokens, passwords, or keys into a local gitignored file (for example `.tmp/<name>.env`) and provide a copy-paste command to create and open that file. Always include the explicit warning: `Never paste the token into the chat.`
5. **Match the user's actual OS and shell**: Provide copy-pasteable commands tailored to the user's active OS and shell:
   - **Windows PowerShell**: Use `C:\...` paths and `;` statement separators (never `&&` in Windows PowerShell 5.1, never bash `cat << 'EOF'` heredocs, never `/c/...` MSYS paths).
   - **macOS / Linux (`bash` / `zsh`)**: Use standard POSIX paths and shell commands.
6. **Exact UI labels in their original console language**: Write `Generate Token`, `Squash and merge`, `Branch Tracking` in backticks exactly as shown on screen. Never translate or paraphrase UI buttons.
7. **One step = one action**: If a sentence needs "and" between two actions, split it into two numbered steps.
8. **Final step is always a resume trigger**: End with: `Reply "done" - then I will <exact next action the agent will take>.`
9. **Prioritize when there are multiple tasks**: Number the tasks, state the total time across all tasks, highlight which task is urgent/blocking right now vs. what can wait, and note which tasks are independent.
10. **Zero filler**: No introductory pleasantries, no closing "Hope this helps!", and no recap of what was just listed.

## Copy-Paste Template

```markdown
## <Action Title> (~2 min)

> <Optional 1-line context only if it changes what the user clicks.>

### Step 1: Open the token settings (15 s)
Click: https://example.com/settings/tokens/new
*(If the link lands on the dashboard: Left sidebar -> `Settings` -> `API Tokens` -> `Create token`)*

### Step 2: Generate the token (45 s)
1. Set `Token name` to `ci-deploy`.
2. Check scopes: `read:packages`, `write:packages`.
3. Click `Generate Token` and copy the value.

### Step 3: Save the token to a local gitignored file (30 s)
Run in your terminal (creates and opens the gitignored file):

**macOS / Linux (`bash` / `zsh`):**
```bash
mkdir -p .tmp && printf 'SERVICE_TOKEN=\n' > .tmp/service-token.env && ${EDITOR:-nano} .tmp/service-token.env
```

**Windows (`PowerShell`):**
```powershell
New-Item -ItemType Directory -Force -Path .tmp | Out-Null; Set-Content -Path .tmp\service-token.env -Value "SERVICE_TOKEN="; notepad .tmp\service-token.env
```

Paste the token right after `=`, save, and close the editor. **Never paste the token into the chat.**

### Step 4: Resume (5 s)
Reply `done` - then I will load `.tmp/service-token.env`, verify the connection, and finish the deployment.

**Total time: ~2 min**
```

## Anti-Patterns (`Bad` vs `Good`)

| Bad | Good |
|---|---|
| "Go to GitHub, open Settings, then Developer settings, then Tokens..." | `Click: https://github.com/settings/tokens/new` + 1-line italic fallback |
| "Paste the API key here in the chat so I can configure it." | "Paste the key into `.tmp/api.env` (verified with `git check-ignore`). Never paste the token into the chat." |
| `mkdir -p .tmp && cat << 'EOF' > .tmp/a.env` on a Windows PowerShell machine | OS-native command matching the active shell (`New-Item ...; Set-Content ...; notepad ...` on PowerShell) |
| Long paragraph explaining how OAuth scopes work under the hood | `Check scopes: repo, read:org, workflow.` |
| "Click Create token (or Generate key, whatever the button says)" | Check docs first and quote the exact UI label: `Click Generate new token (classic)` |
| Ending with "Let me know once you've had a chance to do this!" | `Reply "done" - then I will run the migration verification script.` |
