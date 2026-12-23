# LifeLog OS — Non-Coder Master Guide (Founder's Handbook)

> **Yeh document kis ke liye hai?**
> Yeh **tumhare (Founder / Product Architect)** liye likha gaya hai — simple, clear Hinglish me, bina kisi unnecessary coding jargon ke. Iska maksad hai ki poora **LifeLog OS** vision, har OS module ka kaam, Helium ke saath kaam karne ka tarika, aur GitHub/CI se app build karne ka roadmap tumhare haath me hamesha crystal-clear rahe.

---

## 1. LifeLog OS Kya Hai? (The Core Vision)

**LifeLog OS** sirf ek normal To-Do list ya Notes app nahi hai. Yeh ek **100% Local-First, Privacy-First Personal Operating System** hai — jahan tumhari poori daily productivity ek hi jagah **interlinked** hoke chalti hai:

* **Zero Cloud Lock-in:** Tumhara poora data tumhare apne device par **AES-256-GCM** se encrypted rehta hai. Koi server nahi, koi tracking nahi, koi subscription nahi.
* **Zero Fatigue Design:** Bahut saare all-in-one apps isliye fail hote hain kyunki user bharte-bharte thak jata hai. LifeLog OS me **Essentials Mode** (sirf 4 core screens, zero clutter) aur **Pro Mode** (saare power tools + har chhote feature par ON/OFF toggle) dono honge.
* **True Cross-OS Interlinking:** Har module alag app ki tarah lagta hai, par andar se **ek hi brain (Core Engine)** share karta hai:
  * Task ko Calendar par drag karo → Task ka schedule live update ho jata hai.
  * Timed Habit (e.g., *"30 min Reading"*) par click karo → Focus Timer chalu hota hai, aur khatam hote hi Habit auto-tick ho jati hai.
  * Raat ko 2-minute Daily Review bharo → `Notes OS/Daily Notes/YYYY-MM-DD.md` apne-aap ban kar save ho jata hai (aur agar kuch na likho toh koi khali ghost file nahi banti!).
  * Reports OS sabhi modules ka data jod kar tumhe batata hai: *tum kis ghante sabse zyada productive ho, kaunsi habit karne se focus badhta hai, aur tum time estimate me kitna % kam/zyada lagate ho.*

---

## 2. Tumhare 9 OS Modules (Ek Nazar Me)

| # | OS Module | Main Kaam | Kaise Connected Hai |
|---|---|---|---|
| **0** | **OS Launcher & Shell** | Home Grid / Sidebar Studio / Mobile Dock + Live Widgets + `Ctrl+K` Command Palette + Global Mini-Timer Pill | Har screen par 1-click jump, Quick Capture (`"Revise GST tomorrow 5pm 45m #ca !p1"`), aur desktop par 2 modules Split-View me khol sakte ho |
| **1** | **Task OS** | Super-Productivity grade task manager (`Inbox`, `Today`, `Upcoming`, `Projects`, `Kanban`, `Eisenhower Matrix`) | Subtasks apni ID rakhte hain (2 levels max, Micro-step toggleable), Dependencies, Recurrence, Project delete par tasks ko Inbox me bachane ka safe popup |
| **2** | **Habit OS** | Daily identity & consistency tracker (Yes/No, Numeric `+1`, Timer-Linked, Quit/Bad Habits) | Timed habit → Focus OS; Morning/Evening routines; Mini-Target partial credit; Streak Freeze & Vacation Mode; Loop Strength Score (0–100%); Task Today screen par collapsible Habit strip |
| **3** | **Focus OS** | Pomodoro + Countdown (with overtime-to-Flow) + Flow Stopwatch | **Pause vs Break alag track hota hai!** Pause par 1-tap distraction reason (`Phone`, `Fatigue`, etc.), AFK idle check, offline Web Audio rain/brown noise, Zen Fullscreen & Always-on-Top pill |
| **4** | **Calendar OS** | Day, 3-Day (mobile), Week, Month, Agenda + Time-Blocking | Task drag-and-drop bi-directional sync, **Planned vs Actual Focus Overlay**, Pure Events, unlimited reminders (14-day rolling OS scheduler), `.ics` import/export |
| **5** | **Notes OS** | Obsidian + Notion hybrid Markdown engine | `/` Slash Commands + Live Preview + `[[Wiki-Links]]` + Backlinks + **Unified Knowledge Graph** (Notes + Tasks + Habits + Projects) + Templates + Lazy Auto-Save + Compressed/Uncompressed Media |
| **6** | **Review OS** | Morning MIT + 2-min Daily Shutdown + Weekly + Monthly Review | Incomplete task 1-tap triage, Stale Task detector, auto-saved Markdown digests in `Daily Notes/` & `Reviews/` |
| **7** | **LifeLog OS** | Optional Zero-Fatigue Daily Timeline | Tasks, Focus aur Events auto-fill ho jate hain; user sirf 1-tap optional chips add karta hai (Sleep/Wake, Mood/Energy, Quick Event, Location tag — **zero GPS**!) + 1-tap Privacy Blur |
| **8** | **Reports & Insights OS** | Offline Intelligence & Deep Analytics | Custom zero-bloat SVG Charts, 24h Productivity Heatmap, Estimate vs Actual Bias %, Pause Limit Breaches, Habit × Focus × Sleep correlations, PDF/CSV/Excel/Markdown export |

---

## 3. UI & Aesthetic Philosophy (Modern Calm + iOS Liquid Glass)

* **First Boot Default:** **Clean Minimal** (Light/Dark) — shaant, crisp, zero clutter.
* **Onboarding Step 3:** User ko 5 themes ka live visual preview card milega:
  1. **Clean Minimal** (Default — calm, crisp borders, soft rounded cards)
  2. **iOS Liquid Glass** (Frosted translucent dock/headers/modals, specular rim, squircle cards — *scrolling lists par heavy blur banned hai taaki mobile/PC kabhi lag na kare!*)
  3. **Warm Paper** (Eye-friendly reading/writing mode)
  4. **High Contrast** (Crisp 2px borders, WCAG AAA accessibility, color-blind safe chart patterns)
  5. **AMOLED True Black** (Pure `#000000` battery saver)
* **Custom Accent & Fonts:** Local bundled **Inter** + **JetBrains Mono** (100% offline), Custom Hex Accent Picker (auto-contrast safe), density scale, custom `.ttf/.woff2` upload, aur **Fluid / Snappy / Zero Motion** toggle.
* **Keyboard Shortcuts:** Clean defaults + cheat sheet + **Settings me click-to-record custom shortcuts** (conflict warning ke saath).

---

## 4. Security, Privacy & 7-Day Rolling Auto-Backup

1. **Password Set ya Skip — Dono Safe:**
   * Har record ek random 256-bit master key (DEK) se **AES-256-GCM** encrypted rahega.
   * **Password lagaya:** Password se key lock hogi + Android par Hardware Biometrics (`BIOMETRIC_STRONG`) + optional 24-word local recovery key.
   * **Password Skip kiya:** Desktop OS Keyring (`libsecret`/Credential Locker) ya Android KeyStore key sambhalega — app seedha khulegi bina lock screen ke, par disk par data phir bhi encrypted rahega! Baad me kabhi bhi password add/change/remove kar sakte ho bina data re-encrypt kiye.
2. **7-Day Rolling Auto-Backup (Zero Clutter):**
   * File name: `LifeLog-AutoBackup-YYYY-MM-DD.<ext>`
   * Ek hi din me chahe 50 edits karo, **same-day file in-place overwrite** hogi (kabhi `(1)`, `(2)` duplicates nahi banenge).
   * Default **7 days** retention (Settings me `5` se `30` days adjustable). Day 8 aate hi Day 1 auto-delete.
   * Desktop: `~/Documents/LifeLog-Backups/` | Android: `Downloads/LifeLogOS/` (zero storage permissions!) | Browser: kabhi unwanted auto-download popup nahi aayega.
3. **Cross-Device Transfer (Linux ↔ Android ↔ Windows ↔ macOS):**
   * Manual export me 3 options: **Encrypted `.lifelog`**, **Unencrypted `.json`**, aur **Human-Readable `.zip` (Markdown + CSV)**.
   * Import karte waqt 2 modes: **Full Replace** (safety snapshot ke saath) ya **Smart Merge** (`updatedAt` ke hisaab se dono devices ka data cleanly merge!).
4. **Network Transparency (`*` Rule):**
   * App **100% offline** hai (`connect-src` sirf GitHub update/notice domains ke liye restricted).
   * Startup ke 4 second baad **12-hour cooldown** ke saath sirf GitHub Releases (Update Popup) aur `notice.json` (Developer Notice Popup) check hota hai — aur isey Settings se 1 toggle me band bhi kiya ja sakta hai.

---

## 5. Tumhara Build Workflow (Neon + Helium + GitHub Actions)

Tum non-coder ho aur tumhari machine par heavy native builds nahi chalane hain — isliye hamara **3-Role Assembly Line** exact aise chalega:

1. **Neon (Architect — Yeh Chat):**
   * Blueprint, Data Schema, Design Rules, aur Phase 1–10 ke surgical prompts banayega.
   * Jab bhi koi bada bug, visual audit, ya pre-release QA check karna ho, Neon ke paas aao.
2. **Helium (Executor Worker — AI Studio / Antigravity):**
   * Har Phase (`PHASES/PHASE_01.md` se `PHASE_10.md`) ke liye **ek fresh Helium chat** kholo.
   * Pehle Helium se **Proof-of-Read** karwao (wo `AGENTS.md`, `memory/STATE.md`, aur current `PHASE_XX.md` padh kar short summary dega).
   * Helium har sub-task (`T1.1`, `T1.2`...) implement karega, `npm run typecheck && npm run lint && npm test && npm run build` pass karega, `memory/STATE.md` & `CHANGELOG.md` update karega, aur **local `git commit`** karega.
   * **CRITICAL RULE:** Helium kabhi bhi tumhare local 8 GB PC par `cargo build` ya `./gradlew` nahi chalayega!
3. **Tum (Founder — Verification & Cloud Releases):**
   * Har phase ke baad browser preview (`npm run dev` ya AI Studio preview) me live UI test karo — **Load Sample Workspace** button se 1 click me poora data bhar ke test karo!
   * Sab green dikhe toh `git push origin main` karo.
   * **GitHub Actions** automatically Linux (Arch `.pkg.tar.zst`, `.deb`, `.rpm`, `_FALLBACK_ONLY.AppImage`), Windows (`.exe`, `.msi`), macOS (`.dmg`), Android Signed `.apk`, aur Web PWA cloud me build kar dega.

---

## 6. Fresh Repo Setup Checklist (`krrish1411/Lifelog`)

1. GitHub par naya repository banao: `https://github.com/krrish1411/Lifelog` (Public ya Private, tumhari marzi — GitHub Pages aur Releases ke liye Public best rehta hai).
2. Hamara final combined blueprint `.zip` extract karke seedha repo root me daal do (`AGENTS.md`, `MASTER_BLUEPRINT.md`, `DESIGN.md`, `QA_GATES.md`, `docs/`, `memory/`, `PHASES/`).
3. First commit push karo: `git commit -m "chore: initialize LifeLog OS blueprint and governance pack"`.
4. Phir `PHASES/00_HOW_TO_RUN_PHASES.md` khol kar **Phase 1 (`T1.1`)** se Helium ko kaam par lagao!
