# Interval final prototype design

## Screen flow

| Screen | Main actions |
|---|---|
| Login and registration | Create a new local account, sign in, or explore sample data |
| Password recovery | Follow the simulated reset link and enter a new local password |
| Focus timer | Select a task, control the timer, and save or open a Spotify playlist |
| Tasks | Create, edit, sort, complete, reopen or delete a task |
| Dashboard | View today's totals, weekly focus minutes and recent sessions |
| Settings | Set each duration, restore defaults, and control completion sounds and deadline reminders |
| Profile | Edit the display name or log out |

The original navy sidebar and circular timer carry forward. The settings form groups the three modes, shows units beside each field, and validates whole minutes from 1 to 120. An active or paused countdown retains the duration it started with. An expired timer switches to the next mode and waits for Start. A task draft stays open when the browser rejects a save and can be submitted again.

## Architecture

```mermaid
flowchart LR
    UI["Screens and controls"] --> Logic["Timer rules and validation"]
    UI --> Storage["Browser storage layer"]
    Storage --> Local["Local storage"]
```

The storage key is `interval-prototype-v1`. The saved workspace holds the active account identifier, per-account tasks, preferences, timers and session history. The optional durations object leaves older browser records compatible with the 25/5/15 defaults. Storage is local to the browser and origin. The prototype uses no backend API or remote database.
 
Focus music stores a single canonical Spotify playlist URL per local Interval account. Clicking the link opens a separate browser tab. The timer state stays in Interval.

## Verification

Run `npm test` to build the standalone file, check JavaScript syntax, and run the automated tests. These tests cover the following requirements from the baseline specification.

| BRS IDs | Automated coverage |
|---|---|
| 1.1, 1.2, 1.4 | Register, reload, sign in, and recover saved data in a second app instance |
| 2.1, 2.2 | Task title validation and draft retention after a simulated write failure |
| 3.1–3.6 | Default timing, paused clock, stopped timer exclusion, mode transitions and session logging |
| 4.1 | Completed session includes its duration, time and linked task |

For the deployed system test report, record expected and actual results for two workflows on the actual submission URL. One can cover registering, creating a dated task, selecting it, and verifying the saved task after reload (BRS 1.1, 1.4, 2.1, 2.6). Another can cover starting, pausing and completing a one-minute focus session and verifying the break and dashboard entry (BRS 3.1, 3.4, 3.6, 4.1). Review the class's final BRS before using these traceability references.

## Release handoff

To host the prototype, build with `npm run build` and publish `dist/` as static files on an HTTPS host. No environment values or server migrations are required for this browser-only design. If the team needs live email recovery or shared data across devices, those will require a backend and its own deployment and validation.

Run the five independent usability sessions and the accessibility audit against the version the team will submit. Add the real findings, screenshots, commit links, system test results, and repository and board URLs to the corresponding submission documents.
