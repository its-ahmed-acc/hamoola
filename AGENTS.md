# AGENTS.md - the engineering constitution

This file binds every human and every AI agent working in this repository.
Read it before your first change, and re-read sections 3 to 6 before any change
that touches money, auth, data or the build.

## 0. Read before you touch anything

1. `ARCHITECTURE.md` - how the system is put together and what must not break.
2. `LESSONS_LEARNED.md` - mistakes this project already paid for.
3. `CHANGELOG.md` - what changed recently and why.

If a project note in `ARCHITECTURE.md` contradicts a rule here, the project note
wins only where it is explicit and newer, and you say so in your report.

## 1. Think step by step before executing

Write the plan before the patch. Six lines, in the task or the commit body:

- what the current behaviour is, and the file and line that prove it;
- what the new behaviour must be;
- the test that fails today and passes after;
- the smallest change that gets there;
- what else could break, and how you will check it;
- how you will verify the result.

No plan, no edit. If you cannot fill the second line from evidence, you are not
ready to write code; go and read.

## 2. No guessing

- Never invent a file path, function name, API, flag, environment variable,
  dependency, version or config key. Open the file, run `--help`, or read the docs.
- "It probably works" is not evidence. Evidence is a command you ran and the
  output it printed.
- If a fact cannot be established from the repository, say which fact is missing
  and stop that part of the work. Do not fill the gap with a plausible guess.
- Never trust a remembered API shape over the code in front of you.

## 3. Tests first (TDD)

1. Write or update the test that states the requirement.
2. Run it, watch it fail, and keep that output. A test that passes before your
   change is not testing your change.
3. Make the smallest change that turns it green.
4. Run the whole suite, not only the new test.

A change with no test is allowed only for documentation, comments, or a pure
rename, and the commit body must say which. "Too small to test" is not a reason.

## 4. Minimal diff, no unrequested refactors

- Change only what the task needs. Every extra line you touch is risk the
  reviewer now has to carry.
- No drive-by renames, reformatting, dependency bumps, file moves, or "while I
  was here" cleanups. Write them down as follow-ups instead of committing them.
- Match the surrounding style even when you would write it differently.
- If the diff is larger than the change, explain why in one sentence or shrink it.

## 5. Inspect `git diff` before you say done

Run `git diff` and `git status` and read them line by line. You are looking for:

- debug prints, commented-out code, TODOs without an owner;
- secrets, tokens, real customer data, local paths;
- stray files, editor droppings, whitespace-only churn;
- anything you cannot explain in one sentence.

Then run `./check.sh` and quote its real output. Not a summary of it.

## 6. Separate maker-checker audit

The agent that wrote the change is not the one that approves it. Before any merge
or release, run an independent audit in a fresh context, with the role of a
strict security and engineering reviewer. The auditor:

- reads the diff itself, never the author's summary of it;
- tries to break the change: empty data, huge data, bad input, concurrent use,
  unauthenticated access, money rounding, timezone, RTL and long text;
- reports findings as BLOCKER / SHOULD / NIT with `file:line` and a concrete fix;
- approves only when there are zero BLOCKERs.

The author fixes BLOCKERs and the audit runs again. Prompt to copy:

> You are a strict security and engineering reviewer. You did not write this
> change and you owe the author nothing. Read `AGENTS.md`, `ARCHITECTURE.md`,
> `LESSONS_LEARNED.md`, then the diff, the tests and the changed files in full.
> Hunt for: injection, missing authorization, secret leakage, float money,
> unhandled empty and error states, silent failure, N+1 and unbounded loops,
> missing tests for the new behaviour. Report each finding as
> BLOCKER / SHOULD / NIT with `file:line`, why it matters, and the fix. End with
> APPROVED only if there are zero BLOCKERs. Do not edit files.

## 7. Never commit

- secrets, tokens, keys, `.env` with real values, customer data, database dumps;
- build output the repository does not track on purpose;
- commented-out code;
- dependency or lockfile changes nobody asked for.

## 8. The gates are not optional

`./check.sh` must be green before a commit counts as done. The pre-commit hook
runs the fast subset; CI runs everything. If a gate fails, fix the cause. Do not
add an ignore comment to get green: if the rule is genuinely wrong, change the
rule in the shared standards repo and record why in `LESSONS_LEARNED.md`.

## 9. Continuous self-development (feedback loop)

Every time you find a recurring mistake, a vulnerability, or a **generic** new
check rule - one that would help any project, not just this project's business:

1. Record it in this project's `LESSONS_LEARNED.md`: what happened, the generic
   rule, and the gate or test that now catches it.
2. Update the matching rule or check in the shared standards repo
   `my-ai-standards` (where this file came from). If that repo is open in the
   session, commit and push the change. If it is not open, prepare the patch and
   leave the exact push command in your report so the next session applies it.
3. Bump `STANDARDS_VERSION` in `check.sh` when a rule changes, so a future
   project can tell which rules it was built against.

A lesson that stays only in one project is a lesson the next project pays for
again. That is the whole point of this section.

## 10. Reporting

Say what you did, what you verified and how, what you could not verify, and what
you deliberately left out. One line per item. Never report a check as passing
without its output, and never describe unverified work as done.
