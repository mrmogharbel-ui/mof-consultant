# Lebanon MoF Consultant

An independent reference on Lebanese Ministry of Finance laws: each mother law, the laws that amended it, and the Ministry's branch texts (decrees, minister's decisions, circulars, notices), with rates, deadlines and penalties.

- **The website:** https://mrmogharbel-ui.github.io/mof-consultant/ (works on any phone or computer, no login).
- **Kept current by a robot:** every morning GitHub runs `robot/watch.mjs`. It reads the Ministry of Finance pages listed in `data/watch.json` (the Arabic and English homepages, the Laws and Regulatory Texts pages for each tax) and two news feeds. Anything new appears on the site under "Latest from the Ministry", and the robot opens an **Issue** titled "New Ministry of Finance items", so the editors get an email.
- **Right now** GitHub Actions is paused on the owner's account (billing lock), so a daily Claude task runs the same robot at 06:35 Beirut, adds new texts to the library and pushes the update. Once GitHub billing is fixed, the GitHub robot runs on its own as well.
- **No accounts or keys needed.** "Ask Claude for a written opinion" copies a question pack (the question plus the closest library entries) and opens Claude; any Claude account works.

This is not a Ministry of Finance website and not legal advice. Check the official text before acting.

## Who can edit

The owner adds editors under **Settings > Collaborators > Add people** (they need a free GitHub account). Editors can change the library from the browser; no software is needed.

## Add a new law, decree or decision

1. Open the robot's Issue (or the item on the site) and read the Ministry's document.
2. Open `data/laws.json` and press the pencil (Edit).
3. Find the mother law it belongs to (`"id": "vat"`, `"itl"`, `"sal"`, `"tpl"`, `"bpt"`, `"inh"`, `"stamp"`, `"ind"`, `"re"`, `"cus"`, `"pf"`, `"special"`) and copy one entry inside its `"branches"` list. Change:
   - `"type"`: `law` (amending law), `decree`, `decision` (minister's decision), `notice` (notice, memo, circular) or `draft`
   - `"ref"`: the number, e.g. `"Decision 942/1"`
   - `"date"`: `"YYYY-MM-DD"` (or `"YYYY-MM"` if the day is unknown); `"dateLabel"` is optional text shown instead
   - `"gist"`: what it does, in one or two sentences
   - `"link"`: the Ministry's document link
   - `"sources"`: source ids from `data/sources.json` (add a new source there if needed)
4. Mind the commas between entries. Press **Commit changes**. The site updates in about a minute.
5. Close the Issue.

Rates, deadlines and penalty tables are in `data/reference.json` and are edited the same way.

## Files

| File | What it holds |
|---|---|
| `index.html` | The website |
| `data/laws.json` | Mother laws, amendments and branch texts |
| `data/reference.json` | Rates, moved deadlines, coming dates, penalty tables |
| `data/sources.json` | Every source, numbered on the site |
| `data/worklog.json` | How the library was built and what was checked |
| `data/watch.json` | Pages the robot reads; add a page by copying a line |
| `data/updates.json` | What the robot found (written by the robot) |
| `data/robot-state.json`, `data/robot-status.json` | The robot's memory and last run (written by the robot) |
| `robot/watch.mjs` | The robot |
| `.github/workflows/mof-watch.yml` | The robot's daily schedule |

## Run the robot by hand

**Actions > MoF watch > Run workflow.**

If every page fails (for example, the Ministry's site is down), the run fails and GitHub emails the owner. If the Ministry changes its page layout, the robot's status table on the site shows "failed" for that page. Then update the matching parser in `robot/watch.mjs`.

## Turn on the website (once)

**Settings > Pages > Build and deployment > Source: Deploy from a branch > Branch: main, folder / (root) > Save.**

Library as of 3 December 2026. Built by Mohammad Mogharbel with Claude.
