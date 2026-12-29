# Workload limits

A runbook for Infinitary. It shows CPU, memory and tasks on each of your computers, and lets you set limits your first mate follows before it starts new work.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="preview-dark.png">
  <img src="preview-light.png" width="320" alt="The Workload limits panel with three made-up computers. Each has rings for CPU, memory and tasks, its limits in words, and a list of running, idle and waiting tasks.">
</picture>

The computers and tasks in the pictures are made up.

## What you see

- A ring each for CPU, memory and tasks, for any number of computers. CPU is an average of the last minute.
- The limits you set, in words under the rings, and a mark on the CPU and memory rings where each one is. The ring turns amber at the limit.
- One line that says why new tasks wait, when a limit holds them back.
- The tasks by name, in three groups. Press a task to open it.
  - **Running**: being worked on now.
  - **Idle**: work stopped. It was interrupted, or the app has no reason recorded.
  - **Waiting**: paused for a reason, such as checks, another task or an answer from you. The reason is beside it.
- Each computer by its name, and which mate it is. Your first mate's computer is always the first. Press the arrow on another to move it up. Your order stays in the panel's own settings, and until you set one, the lines in the block decide.

A figure the app could not read shows as not read, never as zero.

## How it differs from other shared panels

- **Ship status** sums up task counts, computer load, provider limits and waiting decisions. Workload limits lists each computer's tasks by name and lets you set limits.
- **Task cards** shows each task and its steps, and starts backlog work. Workload limits groups tasks by computer and says when new ones wait.
- **Computers** panels show each computer's CPU, memory and disk. Workload limits adds tasks and limits, and shows no disk or GPU.
- **Model usage** shows AI account quota. Workload limits reads no AI account.

## Set your limits

1. Press **Set up limits** and send the message it writes. Your first mate adds a small block to one of your automations, or makes a new one.
2. Press **Change limits** on a computer, choose the limits and press **Save**.

| Limit | You can choose | Starts at |
| --- | --- | --- |
| Tasks | 0 and up, or No limit | No limit |
| CPU | 10% to 100%, in steps of 5 | 100%, which means no limit |
| Memory | 10% to 100%, in steps of 5 | 100%, which means no limit |

Save changes only the numbers you changed, in that computer's line of the block, then reads it back. The limits under the rings are what was kept. If one of those numbers also changed elsewhere since you opened it, nothing is saved and the panel shows you the new one first.

## What a limit does not do

A limit is a rule your first mate follows. It is not a cap.

- It holds back new tasks. It never slows, pauses or stops one that runs, so a computer can still reach 100%.
- What you ask for yourself always starts.
- Work that is already queued can still start when its computer is over a limit.
- Waiting tasks count towards the limit. Reviews do not.
- Your first mate fills free places from your backlog only after you say yes to that.
- If you save at the same moment something else edits the automation, one change can replace the other.
- Save edits the automation, so the app takes back a run of it that was not handed over yet.

## What it can reach

The panel reads your computers' CPU and memory, your tasks and your automations. It may edit an automation, only when you press Save. It reads no AI account and sends nothing anywhere.

## Credits

The rings and marks follow [Model usage](https://github.com/leo1oel/model-usage) by leo1oel (MIT, Copyright (c) 2026 leo1oel). The icons are from [Lucide](https://lucide.dev) (ISC). Both notices are in [LICENSE.txt](LICENSE.txt).
