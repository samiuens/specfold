---
name: sf-questions
description: Answer the open questions that park changes, all in one sitting. Lists the inbox with specfold questions list, asks each question with the native question UI and stores the user's answer with specfold questions answer.
---

# sf-questions

Use this when the user wants to go through parked questions, when `specfold status` shows a change `parked`, or when `sf-apply` points here because nothing can be dispatched. An answer un-parks the change once it has no open question left.

## Steps

1. Run `node scripts/specfold.mjs questions list --json` (add `<change>` to stay with one change). It lists the open questions of every active change, oldest first. With `"ok": false`, name each entry of `errors` (a malformed `questions.md`, with file and line) to the user; that change stays parked until the file is fixed. No question and no error: say there are no open questions and stop. In the knowledge profile there are no changes, so this is always the case.
2. Before a question with category `assumptions` (the review question), show the user `node scripts/specfold.mjs assumptions list <change>`: it asks to review the assumptions logged since the last review.
3. Ask each question through the tool's native question UI (in Claude Code: `AskUserQuestion`, up to 4 questions per call, header at most 12 characters):
   - one question each, naming its change, id, category and task;
   - its options, the recommendation first, marked "(Recommended)";
   - the user can always answer in their own words.

   Without such a UI, ask in plain text, one question per line, each with the recommendation.
4. For each answer, run `node scripts/specfold.mjs questions answer <change> <id> "<answer>"`. It stores the answer in `questions.md` and adds a row with source `user` to the brief's Decisions table. An answer must be one line without `|`; rephrase it with the user if the command refuses it.
5. Finish with `node scripts/specfold.mjs status` and name the changes that are no longer parked; `sf-apply` resumes them when run again.

## Rules

- Never answer for the user. A missing, empty or timed-out answer is no consent: the question stays open.
- A question the user skips stays open; move on to the next one.
- Never edit `questions.md`, `assumptions.md` or the brief by hand; only the CLI writes them.
