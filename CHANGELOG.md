# Changelog

Newest first.

- 2026-12-12: Errors on people's screens are now saved (message and place only, no names or emails) and listed in the daily health report, so the Failure Watcher sees them (huddle-errs).

- 2026-12-06: System Health shows how full the polls and answers files are, and a daily Storage Check flags any file over 70% of the 1 MB a save can hold. Past days and today in the New Poll week grid are easier to read. The checks can now be run as if it were any date (CN-288).
- 2026-12-06: Lighter gray text and the "If need be" color are a little darker (lighter in dark mode) so they are easier to read, and the answers grid on the answer page can be scrolled with the keyboard. Every upload now checks each page for accessibility problems.
- 2026-11-30: Background problems now show on System Health instead of pop-ups. My Polls no longer carries a note about answering through links, and messages about your own saves no longer mention GitHub.
- 2026-11-29: Saves wait out GitHub's hourly limit instead of failing. Huddle checks for new answers every 2 minutes (3 when the page isn't being used, never in a background tab) and re-reads polls every 15, so all MISMO apps stay under GitHub's shared limit.
- 2026-11-26: Masthead matches the other MISMO tools.
- 2026-11-25: The browser's Back button goes to the last page you were on and closes an open poll or box first; it never undoes a change.
- 2026-11-25: Browser tab icon now matches mismo.org.
- 2026-11-22: One New Poll button (top right); the empty list no longer repeats it.
- 2026-11-22: Delete a poll for good (asks first; Archive is still there for putting one away).
- 2026-11-22: Until answering online is live, a poll link says so and asks people to reply to the organizer's email, instead of saying the link doesn't match a poll.
- 2026-11-22: Twelve automatic checks on every upload; GitHub publishes the site only when they all pass. DEVELOPING.md guide added.
- 2026-11-22: Help documents everything: what people see when they answer, knowing when someone answers, My Polls, the Admin Dashboard, links blocked by company networks, access and every connection.
- 2026-11-22: System Health and the notices now say answering through links waits only on Perry's relay update (the projects.json setting is on).
- 2026-11-22: First version. My Polls with At a Glance, latest answers and what's coming up; New Poll with a week picker, whole-day polls, typed dates and times; settings for if need be, hidden answers, one choice, a limit per time, email required/optional/off, comments, closing automatically and emails on each answer; the poll panel with the answers grid, best time, answers typed in by hand, removing and bringing back answers, people invited with personal links, email drafts in Outlook (send, remind, the chosen time), pick a time, Outlook invite and .ics; close, reopen, duplicate, archive; System Health and Help. The answer page shows times in each person's own time zone, others' answers unless hidden, and remembers each person so they can change their answers.
