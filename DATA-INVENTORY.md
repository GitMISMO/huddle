# Huddle: Data Inventory

What personal data Huddle holds, following MISMO's rule in GitMISMO/mismo-connections `DATA-RETENTION.md` (5 years
without activity; 2 years for email-only contacts). Written Dec 6, 2026 for CN-242 (To Rock Solid item
`huddle-inventory`). Writing it changed no data and cleared nothing.

## What It Holds, and Where

All of it is in the **private** repository `GitMISMO/huddle-data`, read and saved only through the save relay.
This repository (`GitMISMO/huddle`) is public and holds no personal data; the preview's polls are made up.

| File | Whose data | Personal details |
| --- | --- | --- |
| `data/polls.json` | Organizers (staff and facilitators) | Organizer's sign-in email (`members`, `owner`, `updatedBy`, `log`) and name (`ownerName`) |
| `data/polls.json` | People invited by name | `invitees`: name and email the organizer typed in |
| `data/polls.json` | People whose answers were typed in by hand | `manual`: name, email if given, answers, comment |
| `votes/votes.json` | People who answered through a link | Name, email (if the poll asks), answers, comment, when they answered |

In people's own browsers (not in any file MISMO keeps): an organizer's unsaved changes until they save
(`tools:huddle:unsaved:<email>`), and on the answer page the person's own edit link (`tools:huddle:me:<poll id>`).

Not Huddle's to clear: the email to an organizer when someone answers goes through the relay's mail flow and lands in
their Outlook; Outlook is covered by MBA, not by this rule.

## What Counts as Activity Here

- **Organizer:** making or saving any poll (`createdAt`, `updatedAt`).
- **Person answering:** sending or changing an answer (`at`, `created`).
- **Invited or typed-in person:** being added or updated by the organizer (`addedAt`, the poll's `updatedAt`).

Nobody in Huddle is an email-only contact: an answer or an invitation to a meeting is activity, so the **5-year** rule
applies to everyone here, never the 2-year one.

## How Long It Keeps It Today

For good. Nothing in Huddle clears anything on a timer. Archived polls and taken-off answers (`hiddenVoters`) stay in
the files. **Delete** removes a poll from `data/polls.json`, but its answers stay in `votes/votes.json` (the staff page
can't write that file), and GitHub's history of `huddle-data` keeps every earlier version of both files.

## How Many People the Rule Would Clear Now

**0** (counted Dec 6, 2026). Both files are empty today: `data/polls.json` has no polls and `votes/votes.json` has no
answers. Huddle started Nov 22, 2026, so nothing in it can be 5 years old before Nov 2031.

GitHub's history of `huddle-data` holds one poll saved on Nov 22, 2026 and later removed (one organizer's email, no
invitees, no answers). It is not 5 years old either; trimming history is the separate step in DATA-RETENTION.md.

## When the Clean-Up Job Comes (after Jonna's OK)

It would remove, per person with no activity for 5 years: their entry in `invitees`, `manual` and `votes/votes.json`
(keeping the count of answers per time), and the organizer's name and email on polls whose organizer has had no
activity, plus answers left behind by deleted polls. Each clearing goes in its own log without the details.
