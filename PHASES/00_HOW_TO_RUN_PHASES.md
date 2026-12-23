# How to Run LifeLog OS Phases with Helium (Founder's Execution Playbook)

> **Yeh file kis ke liye hai?**
> Yeh tumhara **exact copy-paste playbook** hai jab tum `krrish1411/Lifelog` repo me **Helium** (AI Studio / Antigravity / lightweight coding worker) se Phase 01 se Phase 10 tak code likhwaoge.

---

## Golden Rules (Kabhi Mat Todna)
1. **Har Phase = Nayi Fresh Chat:** Phase 01 khatam hone par wahi purani chat mat kheench — Phase 02 ke liye bilkul nayi Helium chat kholo. Isse context clean aur fast rehta hai.
2. **Pehle Proof-of-Read, Phir Code:** Seedha "Phase 1 bana do" mat bolo. Pehle **Step A (Proof-of-Read)** bhejo taaki Helium confirm kare ki usne `AGENTS.md`, `memory/STATE.md`, `memory/DO_NOT_BREAK.md`, aur `PHASES/PHASE_XX.md` actually padha hai.
3. **1 Sub-Task Group = 1 Local Commit:** Helium ko har sub-task (`T1.1`, `T1.2`...) par Hard Shell Gate pass karke local `git commit` karne do — **abhi `git push` nahi**.
4. **Live Preview Verification:** Jab poora Phase complete ho jaye, tab `npm run dev` (ya AI Studio preview) me app kholo, **Load Sample Workspace** (Phase 09 ke baad) ya manual test se UI check karo, aur sab sahi lage tab `git push origin main` karo.
5. **No Local Native Builds:** Agar Helium galti se `cargo build`, `cargo tauri build`, ya `./gradlew` chalane lage, turant rok do — 8 GB RAM host par sirf `npm run typecheck && npm run lint && npm test && npm run build` chalega!

---

## Copy-Paste Prompt 1: Session Starter (Proof-of-Read)

Har naye Phase ke start me `PHASE_01.md` ko current phase number se replace karke yeh paste karo:

```text
You are the Execution Worker (Helium) for LifeLog OS (`krrish1411/Lifelog`).

Before editing or creating ANY file, perform the Mandatory Proof-of-Read Protocol:
1. Read `AGENTS.md`
2. Read `memory/STATE.md` and `memory/DO_NOT_BREAK.md`
3. Read `PHASES/PHASE_01.md` completely (and referenced spec files in `docs/specs/` and `DESIGN.md`)

Reply ONLY with a concise Proof-of-Read block (max 8 lines) listing:
- Last completed phase and next target task ID (e.g., T1.1)
- Exact files you will create/edit for T1.1 only
- The exact Hard Gate commands you will run before committing T1.1
- Confirmation that you will NOT run cargo/gradlew locally and will NOT git push.

STOP after the Proof-of-Read block and wait for my "Proceed T1.1" command.
```

---

## Copy-Paste Prompt 2: Execute Current Sub-Task

Jab Helium ka Proof-of-Read sahi lage (usne sahi files aur rules pakad liye hon), tab yeh bhejo:

```text
Approved. Proceed with T1.1 ONLY from `PHASES/PHASE_01.md`.
Follow every exact file path, schema interface, design token, and guardrail in `AGENTS.md` and `memory/DO_NOT_BREAK.md`.
After implementing T1.1:
1. Run the exact Hard Gate shell assertions and `npm run typecheck && npm run lint && npm test && npm run build`.
2. Update `memory/STATE.md`, `memory/PROJECT_MAP.md`, and `memory/CHANGELOG.md`.
3. Create a local `git commit` (`feat(phase-01): T1.1 ...`). DO NOT `git push`.
4. Stop and report changed files, commit SHA, and exact gate outputs so I can say "Continue T1.2".
```

---

## Copy-Paste Prompt 3: Next Sub-Task (`Continue`)

Jab `T1.1` ka gate 100% green ho aur commit SHA mil jaye, bas itna likho:

```text
Great. Now execute T1.2 ONLY from `PHASES/PHASE_01.md`. Run its Hard Gate, update memory files, make a local git commit (no push), and stop with the summary.
```

---

## Agar Koi Gate Fail Ho Ya Bug Aaye Toh Kya Karna Hai?
* **Small lint/type error:** Exact error output copy karke usi Helium chat me paste karo: *"Fix this exact error without relaxing TypeScript strictness or ESLint rules, then re-run the Hard Gate."*
* **Complex UI/Architecture/CI bug ya 2 baar fail ho:** Error output + affected files le kar **Neon (Architect)** ke paas aao — Neon exact surgical fix prompt bana dega!
* **Release Tagging se pehle:** Hamesha `QA_GATES.md` ke 10 gates Neon se audit karwao before running `git tag -a vX.Y.Z`.
