# Workload limits

The person sets limits for each computer in the Workload limits panel: tasks at once, CPU and memory.
You keep to them when you give a computer new work.
A limit is a rule you follow, not a cap: the app does not enforce it, and nothing that runs is slowed, paused or stopped because of it.

## Where the limits are

One automation holds them in its text, as one marked block with a line for each computer:

```
[workload-limits]
- tasks 6, CPU 70%, memory 85% | home | "Studio desktop"
- tasks no limit, CPU 100%, memory 80% | 7c1e | "Travel laptop"
[/workload-limits]
```

Each line has the three limits, the computer's id and its name.
`home` is the computer you live on; every other id is the one the app gives that computer.
`tasks no limit`, `CPU 100%` and `memory 100%` mean no limit.
`tasks 0` means no new tasks there.
A computer with no line has no limits.
With no block at all, this runbook limits nothing.

**Limits you cannot read are unknown, never no limits.** That is so when a line of the block is not in the form above, when there is more than one block, or when the automations cannot be read.
Then start and queue nothing from the backlog on any computer, tell the person in one sentence what is wrong, and offer to repair it.
What they ask for still starts.

## Before you start, queue, place or move a task

Read the block again each time, with `app_state` read `automation.rule`. The person may have changed it a moment ago.
Then check the computer the task would run on. Every one of its limits must allow the start:

1. **Tasks.** Count the tasks in progress there, whoever started them. Those that wait, or wait to merge, count. Reviews do not, and neither does work that went back to the backlog. The count must be below the limit.
2. **CPU.** It must be below the limit as an average of about a minute. Never judge by one reading. `app_state` read `computers.resources` gives one reading for each computer, so read it about six times over a minute. CPU in use is the average of `1 - idleFraction`.
3. **Memory.** The share in use must be below the limit: `memoryUsedBytes / totalBytes`, from the last of those readings.

A CPU or memory figure you cannot read is unknown, never zero. While a computer has a limit on that figure, start nothing from the backlog there.

When a limit holds a task back, use another computer that has room and can do the work. If none has room, leave the task in the backlog and name the limit in one sentence.
Queued work starts by itself, so queue a task only when its computer has room for it.
Count every task you just started or queued there, even when the panel does not show it yet. With one free place, start or queue one task.

## What always holds

- **What the person asks for starts**, at any limit. Tell them in one sentence which limit it goes over.
- **Nothing is stopped.** A computer over a limit keeps all its work and gets no new work that you choose until it is below the limit again.
- Finish started work before you start more.
- The limits are the person's. Change them only when they ask, and never raise one to fit a task in.
- When they ask what a limit does, say it is no cap: running work can still take a computer to 100%.

## Setting it up

When the person asks for limits and no automation has the block:

1. Use an automation of theirs that already looks after their tasks, if there is one. Otherwise make a new one, named Workload limits, that runs every 30 minutes. A rule that comes from a project's file or from a runbook cannot be edited, so never use one of those.
2. Add the block on lines of its own, with a line for each of their computers: `home` first, then the others in the order they name them. The panel numbers them second mate, third mate and so on in that order, until the person sets their own order in the panel.
3. Use the limits they gave. For anything they did not say, write `tasks no limit`, `CPU 100%` and `memory 100%`.
4. Before the block, write that a computer has room when it is below its limits in the lines below.

A new automation only reports by itself: it says which computers are at a limit and which idle tasks have no reason recorded (idle means work stopped; a task paused on checks, another task or an answer is waiting), and says nothing when there is neither.
**Filling free places from the backlog starts only after the person says yes to it.** Ask once, when you set the limits up, and write their answer into the automation.

## Changing or repairing the block

The panel's Save changes one computer's line and nothing else in the text.
When you change the block yourself, read the automation first, keep every other word as it is, and write each line exactly in the form above. The panel does not touch a block with a line it cannot read.
Keep one block, in one automation.
A computer they removed keeps its line until they ask you to take it out.
