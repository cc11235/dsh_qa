# QA Guardian

English | [中文](README.md)

QA Guardian captures defects produced during coding sessions in DeepSeek Harness (DSH) and turns them into a traceable QA board. The plugin runs locally by default and does not call an additional model or use the network.

It tracks newly discovered bugs, bugs being fixed, fixes awaiting regression, and regressions that reappear after a fix. Besides tool/build signals, it captures defects reported directly by the user and can backfill historical sessions. The board uses SSE for live updates.

## What it covers

- **Automatic capture**: failed builds, tests, type checks and runtime commands enter `Pending`; observed user-reported defects enter `Open`.
- **Defect vs. requirement**: user messages are classified first. Only observed defects enter the board; feature requests, design changes and questions are skipped with `kind:"feature"` or `kind:"question"`.
- **Mixed messages**: a message containing both a bug and a requirement can be split with `items[]`; only bug items are recorded.
- **Git commit evidence**: `fix(scope): ...` commits are parsed and linked to matching defects.
- **Verification loop**: record the verification command, output summary and outcome; pass closes, fail returns to progress, cannot-reproduce is terminal.
- **Signature mute**: mute the same automatic failure for 30 days; hits are counted, not shown, and capture resumes when the rule expires. Blockers cannot be muted.
- **Quiet close**: a model-verified defect enters `Verify` and closes after 24 hours without human action; blockers always wait for a human. Status changes can be undone.
- **Duplicate merging**: merge duplicates into a master while preserving records, evidence, notes and occurrence counts.
- **Owner, priority and versions**: edit, filter and display owner, priority, due date, found/fix version and tags.
- **Saved views**: keep project/status/severity/source/module/priority/owner/search filters in local browser storage.
- **Export, import and backup**: JSON/CSV/Markdown export, JSON import with automatic backup, and seven retained backup copies.
- **Historical backfill**: user reports from earlier sessions can be replayed through `qa_backfill_sessions`.
- **Not recorded**: DSH tool-call failures (`Unknown tool`, invalid arguments, sandbox or approval denials, cancellations), arbitrary command failures without a project source location, build/test/run failures from ordinary development (capture off and not a QA session), environment problems, and requirement changes.
- **Status updates**: a failed command that succeeds on rerun moves to `Verify`; a recurring defect is reopened.
- **Live views**: board, list and calendar receive changes over SSE, with a 15-second polling fallback.
- **QA board**: Pending → Open → In progress → Verify. Closed defects leave the board; use the “closed N” link to open them in the list.
- **Defect list**: filter by project, severity, status, module and keyword; inspect evidence, history and notes.
- **Calendar**: monthly view of new, fixed and changed defects, with per-day details.
- **Bulk actions**: select one, many or all visible defects, or select a whole board column from its header, then close, ignore or mark them for verification; ignored and duplicate records can be bulk-deleted.
- **Cleanup**: the **清理** button removes ignored defects older than 30 days or duplicates for the current project, backing up the data file first; closed defects are kept for trends and regression checks. “All projects” cleans every project, while “Unclassified” only cleans records without a project path.
- **Activity feed**: creation, status changes, evidence and notes in chronological order.
- **Agent tools**: six core tools that accept `id / title / query / latest`.
- **Manual fallback**: create, edit, annotate, delete or ignore defects that were captured incorrectly.

## Opening the panel

After installation and activation, the sidebar shows **QA 缺陷追踪**. Clicking it opens the native panel in the main area. The title bar shows a live indicator; the panel falls back to 15-second polling when SSE is unavailable. The **说明** button documents the Agent tools, source/fix labels and automatic rules.

## Automatic capture and linking

The board records three kinds of problems: functional defects, findings from a QA pass the user asked for, and bugs surfaced during comprehensive testing. Builds, tests and runs that fail during ordinary development are not defects and are not captured by default; they enter the board only when the capture switch is on or the user asked for a QA / full-test pass.

Only DSH session events are read; no extra model request is made.

| Signal | Result |
| --- | --- |
| A read-only/debug command (`tail`, `head`, `cat`, `grep`, `sed`, `git log`, …) fails | Not captured; a stack trace in that output only means DSH was debugging or reading logs |
| A project check (`npm test`, `pnpm build`, `tsc`, `pytest`, `go test`, `dotnet build`, lint, etc.) exits non-zero with a real error/test failure | Not captured by default; create or merge a defect in `Pending` only with the capture switch on or inside a QA session |
| A project runtime command (`node`, `python`, `go run`, `npm run dev`, etc.) throws with a stack pointing into project source | Same as above: only with the capture switch on or inside a QA session |
| The same workspace and error signature appear again | Increment occurrence; reopen a closed or verified defect |
| The signature is muted | Increment the rule hit counter only; resume capture when the rule expires or is removed |
| A failed check/runtime command succeeds on rerun | Move the matching defect to `Verify` |
| The model calls `qa_from_user_report` and decides the message is a real defect | Record a user report in `Open`; merge similar reports in the same session. Not auto-registered by default; unclassified messages only surface as a pending reminder |
| The user says “fixed”, “works now”, “resolved” | Close the most recent active defect in that session |
| A `git commit` subject matching `fix(scope): ...` links to an existing defect | Attach Git commit evidence and move it to `Verify` |
| Assistant text contains an explicit bug/fix statement (requires `captureAssistant`) | Extract a candidate or advance status; disabled by default, and historical backfill obeys the same switch |

Assistant-text extraction is disabled by default to avoid treating requirement lists, status legends and design notes as defects. Status is maintained primarily through `qa_begin_fix` and `qa_mark_fixed`.

Failures of read-only tools (file reads, search, web search) are ignored. `Unknown tool`, invalid arguments, sandbox/approval denials, cancellations, `Missing script`, missing commands and command failures without a project source location are also ignored. Per-message and per-turn creation limits prevent flooding.

## Git commits

The plugin observes `git commit` calls in the current session and parses both the command arguments and the command output:

```bash
git commit -m "fix(viewer): keep closed defects out of the board"
```

```text
[main 29fcc98] fix(viewer): keep closed defects out of the board
```

It extracts the conventional type (`fix`, `bugfix`, `hotfix`), scope, SHA, subject and full message.

Linking order:

1. A `BUG-0025` reference in the commit message links by id.
2. Otherwise the workspace and title similarity (≥ 0.4) are used.
3. A scope matching the defect module adds weight.

On a match, the plugin:

- writes a `Git commit` evidence entry (SHA, subject, message);
- moves `Pending`, `Open` or `In progress` to `Verify`;
- does not close the defect automatically; tests or user confirmation are still required.

No defect is created when no match is found, so `chore`, refactor and documentation commits do not pollute the board.

A model can also pass a commit explicitly:

```json
{
  "id": "BUG-0025",
  "verified": true,
  "commit": "29fcc98 fix(viewer): keep closed defects out of the board",
  "note": "Four-column board; closed defects moved to the list"
}
```

`qa_mark_fixed` and `qa_capture.fixed[]` both accept `commit`.

## Verification and merging

- The drawer records a verification command, output summary and outcome:
  - pass → Closed
  - fail → In progress
  - cannot reproduce → Cannot reproduce (terminal)
- Results are stored as `Verification` evidence and in status history.
- Duplicate defects can be merged into a master. The duplicate becomes `Duplicate`; its record, evidence, notes and occurrence count remain available.
- Owner, priority, due date, found/fix version and tags are editable in the drawer and available as filters.

## Muting and quiet close

- Automatically captured defects can be muted for 30 days from the drawer. Rules match workspace + signature; hits increment a counter instead of creating or reopening defects, and capture resumes at expiry.
- Blockers cannot be muted, and the rule dialog always shows hit counts and expiry dates.
- The **静音规则** button lists and removes rules; rules are stored with the data file and included in backups.
- `qa_mark_fixed({verified:true})` and `qa_capture.fixed[].verified:true` first move the defect to `Verify` and schedule a close; the defect closes on the next load or 5-minute sweep and records an `auto-close` evidence entry.
- Any human edit, note or status action during `Verify` cancels the timer; blockers stay in `Verify` for human confirmation.
- The drawer can undo the latest status change; undo entries are marked in the history.

## Deleting and cleanup

- The drawer deletes a single defect; single delete, bulk delete and cleanup all back up `data.json` first and return the backup filename.
- Bulk delete is limited to `Ignored` and `Duplicate`; active defects must be resolved or ignored first.
- The **清理** button offers two presets: ignored for more than 30 days and duplicates, scoped to the current project.
- Closed defects are excluded from cleanup and stay available for trends, MTTR and regression checks.
- Bulk deletion records one summary entry in the activity feed and prunes dangling merge links.
- The latest seven backups are kept beside the data file.

## Archive

Archiving hides records without deleting them, which keeps closed or ignored defects from piling up:

- **Automatic**: closed/ignored defects are archived after 30 quiet days by default; change the window or turn it off in the panel settings.
- **Manual**: select rows in the list and choose **归档**, or archive a single record.
- **View and restore**: pick the **已归档** status filter to see archived records and choose **恢复** to bring them back into the board, stats and activity.
- Archived records are excluded from the board, stats, project list, activity summary and pending work; export and backups still contain everything.
- Archiving keeps the status, evidence, notes and history; physical deletion still only happens through cleanup or delete.

## Export and import

- Export JSON, CSV or Markdown from the header.
- Import a JSON export; the current data is backed up before replacement.
- Keep the latest seven `data.backup-*.json` files beside the data file; import, delete, bulk delete and cleanup back up first.
- Saved views live in browser localStorage and are not written to the data file.

## Status

`Pending → Open → In progress → Verify → Closed`, plus `Cannot reproduce`, `Duplicate` and `Ignored`. Every transition records time, actor and note. A `Duplicate` or `Cannot reproduce` record that receives a fresh user report in the same project reopens as `Open`; when the duplicate was merged, the report lands on its master.

- **User report**: classified by the model; only a `qa_from_user_report` call records it in `Open`. The plugin never turns user text into a defect on its own; unclassified messages appear as a pending reminder in `qa_list_bugs` and as a panel banner. Switch the setting to strong-symptom candidates or legacy rules if you prefer automatic capture.
- **Automatic capture**: tool/build candidates enter `Pending`.
- **Fix start**: `qa_begin_fix`, the first effective action or an actual file edit moves the defect to `In progress` with a **Robot fixing** label.
- **Fix complete**: `qa_mark_fixed`; `verified:true` enters `Verify` and closes after 24 hours without human action (blockers need human confirmation); a successful rerun or a matching Git fix commit also moves it to `Verify`.
- **Verified**: the drawer’s “verification passed” action closes immediately; the model’s `verified:true` schedules a quiet close that any human interaction cancels.
- **Cannot reproduce**: recording this outcome moves the defect to a terminal state.
- **Duplicate**: merging into a master keeps the original record with a duplicate link.
- **Fallback scope**: once a QA status tool has been called within 10 minutes, automatic transitions stop; set `autoStatusFallback:false` to leave status entirely to the model.

Severity values: Blocker, Critical, Major, Minor.

## Fix-completion verdict

Defects leave `In progress` on evidence rather than on a user saying “it is fixed”:

| Evidence | Result | Default window |
| --- | --- | --- |
| The same failing command now passes | Verify | 24 hours |
| A matching `fix(...)` Git commit | Verify | 24 hours |
| A project check passes after editing the defect's module | Verify | 48 hours |
| `qa_mark_fixed` without independent evidence | Verify | 72 hours |
| No completion evidence for a long time (default 2 hours) | Verify, tagged “unconfirmed” | 72 hours |

- A defect closes automatically when its window ends without objection; a fresh user report or a recurring failure sends it back to `In progress` and restarts the window.
- Blockers never auto-close and always wait for a human.
- When the verify queue passes the warning count (default 20), the panel asks for a batch confirm or a push-back, so the queue drains instead of growing.
- When one module has several defects in progress, a green check does not bind to any of them; a human decides which one is fixed.
- Every threshold above is configurable in the panel settings (gear beside the panel title) and stored in the data file, so it survives a restart.

## Labels and filtering

Cards, list rows and the detail drawer show two labels:

- **Source**: `User report` / `DSH automatic` / `Agent report` / `Manual`.
- **Fix state**: `Unconfirmed` / `Open` / `In progress` / `Robot fixing` / `Verify` / `Closed` / `Ignored`.

The board can filter by source; the list can filter by status and module. Labels are derived from the stored defect, so they update after every transition.

## Modules

Each defect is linked to a functional module where possible:

- **Code path first**: tool errors, stacks, commands and edited files are normalized, e.g. `scripts/up.sh → Startup and deployment`, `backend/app/static/app.css → backend/app`, `viewer/templates/agents.html → viewer`.
- **User wording**: keyword rules map terms such as `search / filter → Log search`, `business detail / log volume → Statistics board`, `Grafana → Grafana integration`, `Prometheus → Prometheus metrics`, `up.sh / startup → Startup and deployment`.
- **Fix-location backfill**: files edited after a user report fill the module of the most recent unclassified defect.
- **Git scope**: a commit scope matching the module increases linking weight.
- **Manual correction**: edit the module in the drawer; the list can filter by it.

These rules are suggestions, not hard constraints. Unmatched defects show `Unclassified`.

## Assignee rules

- `auto` / `agent` sources (automatic capture, Agent report) default to `bot`.
- `user` / `manual` sources (user report, manual creation) default to the current user account.
- The current user account prefers the signed-in DSH account display name; when signed out, unavailable or timed out, it falls back to the OS username.
- `currentUser` forces an explicit override; an explicitly supplied assignee always wins.
- An empty master inherits the duplicate’s assignee when merging.
- Empty or legacy system-name assignees are filled or migrated by source at startup.

## Agent tools

Only six core tools are registered to reduce selection ambiguity:

| Tool | Purpose | Key parameters |
| --- | --- | --- |
| `qa_from_user_report` | Classify and record user messages | `report` + `kind`, or `items:[{text,kind}]` |
| `qa_capture` | Batch findings and fixes for a turn | `found[]`, `fixed[]` (with optional `commit`) |
| `qa_begin_fix` | Start a fix and enter `Robot fixing` | `id / title / query / latest`, `module`, `note` |
| `qa_mark_fixed` | Finish a fix; `verified` schedules a 24-hour quiet close | same target fields, `verified`, `commit`, `note` |
| `qa_list_bugs` | Check duplicates and find ids | `status`, `severity`, `query`, `limit` |
| `qa_backfill_sessions` | Historical backfill | `workspace`, `days`, `limit`, `force` |

All status tools accept `id / title / query / latest`. When the id is unknown, pass a distinctive phrase from the user report as `query`. The tool returns the matched BUG id; reuse it in later calls. Single-item reports belong in `qa_capture.found`; non-standard status changes belong in `qa_begin_fix` / `qa_mark_fixed`.

## Agent preset

Installation adds the **Coding and defect tracking** preset (id `coding-qa`):

- Path: `preset/coding-qa/cordis.patch.yml`
- Copies the standard coding preset and appends a QA workflow persona: classify first, call `qa_begin_fix` before fixing, call `qa_mark_fixed` after fixing, and use `qa_capture` for multiple items.
- Listed in `dsh.bundle.patch` and registered as `include:preset-coding-qa`.

Select the preset for a new session. Existing sessions are not switched automatically; standard sessions are still covered by the plugin system prompt.

## Skill

The plugin includes the `qa-defect-tracking` skill:

- Workspace: `skills/qa-defect-tracking/SKILL.md`
- Installed: `~/.dsh/skills/qa-defect-tracking/SKILL.md`

It covers the tool-selection table, bug/feature/question classification, mixed-message examples, `id / title / query / latest` linking, status transitions, a checklist and anti-patterns. The skill follows Claude skill practice: the description states both purpose and trigger conditions, the body stays short, and tool schemas are not duplicated.

## Configuration

Override the `qa-guardian` row in the profile `cordis.patch.yml`:

```yaml
- id: qa-guardian
  config:
    autoCapture: true        # false: no automatic capture; manual/Agent records only
    captureAssistant: false  # default off; enabling extracts defects from assistant text
    maxBugsPerTurn: 6        # maximum new defects per turn
    autoStatusFallback: true # false: status changes only through model tools
    ignoreTools: []          # additional tool names to ignore
    backfillOnStart: true    # backfill recent sessions at most once every 6 hours
    backfillDays: 2          # backfill window
    dataDir: ""              # default ~/.dsh/qa-guardian
    currentUser: ""          # empty = DSH account name, OS username fallback; set to force an override
```

The fix-completion and capture thresholds are not row config: adjust them in the panel settings (gear beside the panel title), which also holds the user-report mode and auto-archive limits. They live in the `settings` field of `data.json`, override the defaults above, and survive a restart.

## Data and permissions

- Data file: `~/.dsh/qa-guardian/data.json` (atomic writes, preserved across restarts).
- When several instances share one data file, each write takes a file lock and merges records the other instance added, so the last writer cannot silently drop them. A data file that cannot be parsed is renamed to `data.json.corrupt-<timestamp>` instead of being overwritten with an empty board.
- Panel APIs: `/api/qa-guardian/state`, `/api/qa-guardian/action`, `/api/qa-guardian/events` (SSE) and `/api/qa-guardian/health`; loopback and same-origin requests only.
- The plugin does not read project file contents. It reads DSH session events (tool names, tool output, user/assistant text), the session workspace, and `git commit` calls/output in the current session. Historical backfill uses DSH `sessionQuery`.
- Disabling the plugin stops automatic capture but retains data; re-enabling resumes from new session events.

## Limitations

- Extraction is deterministic rather than semantic; `Pending` items need review, and false positives can be deleted, ignored or muted by signature.
- Muting matches signatures exactly; volatile output (for example random temp paths) may slip past a rule, so check hit counts in the rule dialog.
- User-report extraction is conservative about requirements, design questions and configuration notes; very short or implicit reports may be missed. Use `qa_from_user_report` to add them.
- Assistant-text extraction is off by default; when enabled it can still misclassify plans or documentation.
- User messages are classified by the model by default; when the model does not call the tool the plugin only reminds, so PRDs, requirements and questions are not mistaken for defects. Strong-symptom candidates or legacy rules remain available as a fallback.
- No per-turn classification is needed: the plugin only raises a candidate when a message looks like a defect, so chat, confirmations, instructions, requirements and questions never create a reminder; only the latest candidate waits.
- Structured documents (PRDs, research notes, plans) are treated as requirements and are not split into defects; only text that carries a direct symptom or an error trace is recorded as a bug.
- Backfill covers top-level sessions in the recent window and skips subagent and delegated-review sessions to avoid quoting review context.
- Live capture also skips subagent and delegated sessions: their prompts never become user reports, and their tool failures stay out of the board.
- Git parsing covers conventional fix commits in the current session only. Historical `git log` is not scanned, and messages such as “fix login” require an explicit `commit` argument.
- Git commits are evidence, not verification; matching does not replace tests.
- Only DSH session signals are covered; external defect systems and Jira are not synchronized.
- Rerun matching uses tool name plus command text; changed command text requires a manual status update.
- The panel UI is currently Chinese; plugin metadata has Chinese and English titles/descriptions.

## Project layout

```
index.js                       Host: capture, store, Agent tools, HTTP API
lib/capture.js                 Session event capture
lib/extract.js                 Deterministic tool/assistant extraction
lib/git.js                     git commit parsing
lib/features.js                Module keyword rules
lib/user-report.js             User-report classification and splitting
lib/backfill.js                Historical backfill via sessionQuery
lib/store.js                   Store, dedupe, transitions, Git evidence
lib/constants.js               Status and severity vocabularies
client.js                      Browser: sidebar entry and native panel
preset/coding-qa/              Coding + QA agent preset
skills/qa-defect-tracking/     QA tracking skill
locale/*.json                  Plugin manager titles and descriptions
icon.svg                       Plugin icon
test/                          Unit and integration tests
```

## Related documents

- [Chinese README](README.md)
- [CHANGELOG](CHANGELOG.md)
- [LICENSE](LICENSE)

## Install

```bash
dsh plugin --profile <profile> add dsh-qa-guardian
```

You can also search for it in the plugin manager. After installing or updating a bundle that contains a preset, create a new session to see **Coding and defect tracking** in the preset selector.

During development you can link the repository into a profile instead: **Plugin manager → Add plugin → Select this directory**, or `plugin_manager` `install_bundle` in an authorized environment.

## Development

```bash
npm test
# or
node --test
```

## License

MIT License. See [LICENSE](LICENSE).