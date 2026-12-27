---
name: ticktick
description: Manage the user's TickTick (tasks, lists, calendar, habits, focus) via the official `ticktick` CLI. Use when adding, completing, rescheduling, moving, searching, or organizing TickTick tasks or lists, or when reviewing today's, overdue, or upcoming tasks.
---

# TickTick

The official CLI `ticktick` (`@ticktick/ticktick-cli`, installed globally via npm) talks to the TickTick Open API. It is already authenticated on this machine. Always pass `--json` and parse with `jq` (at `/usr/bin/jq`) or `python3`.

If the command is missing: `npm install -g @ticktick/ticktick-cli`.

## Auth

- Check: `ticktick auth status`
- Sign in: `ticktick auth login` (PKCE, opens a browser; the user logs in and authorizes). If no browser window appears, capture the sign-in URL by putting a shim `open` script on `PATH` that logs its argument, then give the user the URL.
- Fallback: the user creates an API token (ticktick.com web → avatar → Settings → Account → API Token) and runs `ticktick auth token <TOKEN>`.
- Never print, log, or store the token anywhere except the CLI's own storage.

## Account facts (verified 2026-12-21)

- Timezone: `America/Toronto`. All API dates are UTC; the user thinks in local time.
- Inbox project id: `inbox114794721`. It is NOT returned by `project list`, and `task create` REQUIRES `--project` — use the inbox id for inbox tasks.
- `project list` returns exactly 50 lists — possibly an API page limit; if a known list is missing, say so rather than assuming it doesn't exist.
- Lists have French names, often with emoji prefixes. One folder group `🗄Archive` (id `627a75b3887d9114bfc82d04`) holds old lists — never add to or modify archived lists without asking.
- `task search` is unreliable (accents/short keywords can return `[]`). Robust fallback: fetch all open tasks once with `task filter --status 0 --json` (~141 tasks) and filter locally with `jq`/python.

## Recipes

### Dates: local → API (UTC)

```bash
to_utc() { python3 -c 'import sys; from datetime import datetime; from zoneinfo import ZoneInfo; print(datetime.strptime(sys.argv[1], "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo("America/Toronto")).astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%M:%SZ"))' "$1"; }
to_utc "2026-12-25 00:00"   # all-day task -> local midnight
to_utc "2026-12-25 14:30"   # timed task -> local 14:30
```

Reading back: `dueDate` arrives as `2026-12-25T05:00:00.000+0000` (UTC). Convert to local for display (EST = UTC-5, EDT = UTC-4).

**All-day rule (confirmed):** a date given **without a time** must be created with
`--all-day` alongside `--due-date`/`--start-date` (local midnight). The user's dated
tasks are all-day (`isAllDay: true`); without the flag the task shows as a timed
00:00 entry, which is wrong. Only add a time (and drop `--all-day`) when the user
gives one.

### List name → id

```bash
ticktick project list --json | jq -r '.[] | .id + "  " + .name'
```

Match case- and accent-insensitively, ignoring emoji. Always pass the 24-hex id, never the name.

### Add a task

```bash
ticktick task create --title "..." --project <id> \
  --due-date "$(to_utc '2026-12-25 00:00')" --priority 5 --json
```

Other flags: `--content` (notes), `--desc` (checklist), `--all-day`, `--start-date`,
`--priority 0|1|3|5` (none/low/medium/high), `--tags a,b`, `--repeat <RRULE> --repeat-from 0`,
`--items "a,b"` (subtasks), `--reminders`, `--time-zone`.

### Complete / delete / move / reschedule

```bash
ticktick task complete <projectId> <taskId>        # both ids required
ticktick task delete <projectId> <taskId>
ticktick task move --from <pid> --to <pid> --task <taskId>
ticktick task update <taskId> --id <taskId> --due-date "$(to_utc '...')"
ticktick task update <taskId> --id <taskId> --due-date null   # clear date
```

For inbox tasks, `<projectId>` is `inbox114794721` (or read `projectId` off the task from filter/search output).

### Views (today / overdue / upcoming)

`task filter` windows are dueDate bounds in UTC; status codes: `0` open, `2` completed, `-1` abandoned.

```bash
# due today (Toronto): [today 00:00 local→UTC, tomorrow 00:00 local→UTC)
ticktick task filter --start-date "$(to_utc "$TODAY 00:00")" \
  --end-date "$(to_utc "$TOMORROW 00:00")" --status 0 --json
# overdue: due before today's midnight
ticktick task filter --end-date "$(to_utc "$TODAY 00:00")" --status 0 --json
# next N days: --start-date today, --end-date today+N
```

Map each task's `projectId` back to a list name via `project list --json`.

### Other surfaces

`project data <id>` (tasks+columns), `project group list`, `tag list` (has `gcal`),
`habit list`, `focus`, `countdown`, `calendar event`, `preference get` (timezone).
Run `ticktick <area> --help` for exact flags.

## User's organization preferences

> Confirmed by the user 2026-12-21 from screenshots + live account data.

### Template 1 — Live session → `📀Sessions` (`63652ca71046d103094e5993`)

The Sessions list holds live sessions recorded with artists for **Upawa Sessions**,
the user's YouTube channel. `Publier sur YouTube` means publishing that session to
the Upawa Sessions channel.

- Parent title = **artist name**; append ` - <song title>` when a song title is given
  (e.g. `Justin Bieber - Baby`, real example: `Ariane Roy - DOGUE`). **Never put a date in the session title.**
- Subtasks, in this order: `Tournage`, `Mix`, `Montage`, `Publier sur YouTube`.
- **Tournage date** → due date on the `Tournage` subtask (local midnight), not in the parent title.
- **Standby** → prefix the Tournage subtask title with `🟡 ` (e.g. `🟡 Tournage`).
- **Release date** (if any) → due date on the `Publier sur YouTube` subtask.

### Template 2 — Projet → `🎬Projets` (`60fb2c3a42119192b9b789f7`)

- Parent title = project name (real examples: `Clan de la Savate - Videoclip #4`, `Anyma Ora - Centre Vidéotron`).
- Subtasks: `Envoyer la soumission`, `Tournage`, `Montage`, `Envoyer la facture`.
- Same rules: tournage date on the `Tournage` subtask; `🟡 ` prefix when standby.

### Template 3 — Equipment rental → `🎥Locations` (`60c8f3407c03111160e7d8fc`)

- Parent title = `Location <renter name>` — the person or company renting the
  equipment (e.g. `Location JC`).
- The rented equipment goes in the task `--content` (description) as markdown bullets
  (`- 2 x Aputure LightStorm LS 1...`).
- Subtasks: `Cueillette`, `Retour`, `Envoyer la facture`.
- Dates:
  - pickup and return dates given separately → due date on `Cueillette` (pickup) and
    due date on `Retour` (return);
  - only a range or a single day known (pickup/return not specified separately) →
    put that date on the **parent task**'s due date (for a range, the first day;
    confirm with the user if they want the end day carried on `Retour` too).

### Creating a templated task

Subtasks are created with `--parent-id` and still require `--project` (same list id).
Create parent first, then subtasks in template order:

```bash
P=$(ticktick task create --title "Justin Bieber - Baby" \
    --project 63652ca71046d103094e5993 --json | jq -r .id)
ticktick task create --title "🟡 Tournage" --parent-id "$P" \
    --project 63652ca71046d103094e5993 --all-day \
    --due-date "$(to_utc "2027-02-11 00:00")" --json > /dev/null   # date only when known
ticktick task create --title "Mix"  --parent-id "$P" --project 63652ca71046d103094e5993 --json > /dev/null
ticktick task create --title "Montage" --parent-id "$P" --project 63652ca71046d103094e5993 --json > /dev/null
ticktick task create --title "Publier sur YouTube" --parent-id "$P" \
    --project 63652ca71046d103094e5993 --all-day \
    --due-date "$(to_utc "2027-03-01 00:00")" --json > /dev/null  # release date when known
```

### Unconfirmed guesses (ask before relying on these)

- Birthdays → `🎉Anniversaires` (`60c16c8508ad9114bfc836d0`); ideas → `🚀Idées`
  (`60c8e97f76be911160e7a73d`); personal errands → `💁‍♂️Perso` (`60c172154e931114bfc85ef0`).
- Priority 5 only when the user says urgent/important.

## Safety

- Complete before delete; never delete a list without explicit confirmation.
- Confirm before any batch operation (`task complete-batch`, multi-task moves, `project delete`).
- When unsure which list a task belongs in, ask — don't guess into the wrong list.