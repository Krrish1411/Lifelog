# PHASE 06 — Notes OS (Hybrid Markdown, Zero-Ghost Drafts, Media Policy & Unified Knowledge Graph)

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 05 committed & green
> **Target Output:** Complete Obsidian + Notion hybrid **Notes OS** with pure Markdown storage, `/` Slash Commands, Live Preview + Raw Toggle, Zero-Ghost RAM Draft Auto-Save, auto-managed System Folders (`Daily Notes/`, `Reviews/Weekly/`, `Reviews/Monthly/`, `Templates/`), Dynamic Templates, Dual Export/Import (Encrypted Vault AND Clean Unencrypted `.md` ZIP), Compressed/Uncompressed Media Policy (with mandatory Web compression warning banner), Last 10 Local Revision Snapshots, Bidirectional Multi-Note Linking (Notes ↔ Tasks ↔ Habits ↔ Projects), and a custom HTML5 Canvas **Unified Knowledge Graph** (Global + Local 1-hop/2-hop).

---

## Strict Guardrails (DO NOT VIOLATE)
1. **ZERO Unsafe HTML Sinks:** NEVER use `dangerouslySetInnerHTML`, `innerHTML`, or `document.write` anywhere in the Markdown renderer. Parse Markdown into safe React AST nodes!
2. **Zero Ghost Note Rule:** Opening "Today's Daily Note" or clicking "+ New Note" MUST keep the note in an in-memory RAM draft (`isPersisted: false`). Persist to IndexedDB ONLY when real content (`contentMd.trim().length > 0`) is typed or Review OS writes to it; thereafter run `800ms` debounced auto-save.
3. **Web Media Compression Law:** On Desktop & Android, respect `settings.mediaCompressionDesktopMobile` (`compressed | uncompressed`). On Web (`runtime === 'web'`), ALWAYS compress images to WebP (`<= ~500 KB`) AND display a calm info banner: *"Browser storage limits require compressed media. Download the native Desktop or Android app for uncompressed originals."*
4. **Zero Heavy Graph Libraries:** Build the Knowledge Graph with a lightweight custom HTML5 `<canvas>` force-directed renderer (ZERO `d3`, `cytoscape`, `sigma`, or `three.js` bloat).
5. Dynamically import `fflate` only inside `.md` ZIP export/import handlers.

---

## Master Sub-Task Checklist
- [ ] **T6.1:** Safe Markdown AST Parser (`safeMarkdown.ts`: headings, bold/italic/strike, lists, checklists, tables, callouts `> [!tip|warning|info]`, fenced code blocks, `[[Wiki-Links]]`, live `/task(id)` pills, optional LaTeX) + Link Extractor + Unit Tests
- [ ] **T6.2:** `useNoteStore.ts` (Zero-Ghost RAM Draft Buffer, 800ms Debounced Auto-Save, System Folder Ensurer, Last-10 Revision History, Dynamic Template Engine, Compressed/Uncompressed Media Processor)
- [ ] **T6.3:** Hybrid Markdown Editor UI (`NotesOSModule.tsx`: Folder Tree + Search, `/` Slash Command Palette, Live Preview / Split / Raw Toggle, Outline/TOC Panel, Revision History Drawer, Zen Writing Mode, Word Count & Reading Time)
- [ ] **T6.4:** Bidirectional Multi-Note Linking UI (`LinkedNotesSection.tsx` mounted in Task OS & Habit OS drawers + Backlinks Panel + Desktop Split-View jump + Dual Encrypted/Unencrypted `.md` ZIP Import/Export)
- [ ] **T6.5:** Custom HTML5 Canvas **Unified Knowledge Graph** (`graphIndex.ts` + `KnowledgeGraphCanvas.tsx`: Global Graph with entity filters + 1-hop/2-hop Local Graph side widget)

---

## T6.1: Safe Markdown AST Engine & Bidirectional Link Parser

### Exact Files to Create
* `src/core/notes/safeMarkdown.ts` (pure parser producing typed AST blocks/inlines for safe React rendering; zero HTML string injection; parses `[[Target]]`, `> [!tip]`, GFM tables, fenced code blocks, `- [ ]` checklists)
* `src/core/notes/templateEngine.ts` (`renderTemplate(md, context)` expanding `{{date}}`, `{{day}}`, `{{completed_tasks}}`, `{{completed_habits}}`, `{{focus_summary}}`)
* `src/core/notes/linkExtractor.ts` (`extractWikiAndEntityLinks(contentMd, lookupIndexes)` returning resolved `EntityLink` edges for Notes, Tasks, Habits, Projects)
* `src/core/notes/__tests__/safeMarkdown.test.ts`

### Exact Implementation Spec
1. `safeMarkdown.ts` MUST sanitize link URLs (allow strictly `https:`, `http:`, `mailto:`, and internal `#`/entity jumps — strip `javascript:` and `data:` XSS URLs).
2. Unit tests verify: (a) `<script>alert(1)</script>` renders strictly as escaped literal text, (b) `[[Project Alpha]]` and embedded task tokens extract clean `EntityLink` targets, (c) `{{date}}` and `{{completed_tasks}}` template variables expand deterministically.

### Hard Task Gate (`T6.1`)
```bash
test -f src/core/notes/safeMarkdown.ts && test -f src/core/notes/linkExtractor.ts && test -f src/core/notes/templateEngine.ts
! grep -rn "dangerouslySetInnerHTML" src/
npm run typecheck && npm run lint && npm test
```

---

## T6.2: `useNoteStore`, Zero-Ghost Draft Lifecycle & Media Processor

### Exact Files to Create
* `src/core/notes/mediaProcessor.ts` (canvas WebP encoder capping width <= 1600px & quality 0.82 targeting <= 500 KB; enforces compressed mode when `runtime === 'web'`; allows original uncompressed pass-through when Desktop/Android user selects `uncompressed`)
* `src/stores/useNoteStore.ts` (hydrates `note_folders`, `notes`, `note_revisions`, `note_templates`, `entity_links`; loads `media_blobs` lazily per opened note!)
* `src/core/notes/__tests__/zeroGhostNote.test.ts`

### Exact Implementation Spec
1. **Zero-Ghost Draft API:**
   * `openNewNoteDraft(folderId?)` and `openDailyNoteDraft(dateKey)` populate `activeDraft: { tempId, title, folderId, dateKey, contentMd, isPersisted: false }` without touching `vaultDb`.
   * `updateDraftContent(contentMd)` checks: if `!isPersisted && contentMd.trim().length > 0`, promotes draft immediately to a persisted `Note` (`not_...`), writes to `vaultDb`, and sets `isPersisted: true`. Subsequent edits run `800ms` debounced auto-save.
   * `closeActiveDraft()` discards untouched drafts cleanly with zero DB writes.
2. **System Folders:** `ensureSystemFolders()` idempotently creates `Daily Notes` (`daily_notes`), `Reviews/Weekly` (`reviews_weekly`), `Reviews/Monthly` (`reviews_monthly`), and `Templates` (`templates`).
3. **Revision Snapshots:** Whenever a note saves and `>= 5 minutes` elapsed since its last `NoteRevision` (or > 120 chars changed), store a `NoteRevision` and prune oldest beyond **10 revisions** per note.
4. Unit test `zeroGhostNote.test.ts` MUST assert: opening and closing Today's Daily Note without typing leaves `notes` count at `0`; typing `"Hello"` persists exactly `1` note; subsequent edits update that exact ID without duplicates.

### Hard Task Gate (`T6.2`)
```bash
test -f src/stores/useNoteStore.ts && test -f src/core/notes/mediaProcessor.ts && test -f src/core/notes/__tests__/zeroGhostNote.test.ts
npm run typecheck && npm run lint && npm test
```

---

## T6.3: Hybrid Markdown Editor UI, `/` Slash Commands & Zen Writing Mode

### Exact Files to Create
* `src/modules/notes/NotesOSModule.tsx` (lazy-loaded root: collapsible folder tree, search bar, note list, editor pane, right inspector drawer for Outline/Backlinks/Local Graph)
* `src/modules/notes/components/HybridMarkdownEditor.tsx` (clean writing surface, Live Preview / Split / Raw toggle via `useSlidingPill`, `/` Slash Command floating menu positioned cleanly at caret: `Heading 1–3`, `Callout Tip/Warn`, `Checklist`, `Table`, `Code Block`, `Divider`, `Link Task`, `Link Habit`, `Insert Template`, `Attach Image`)
* `src/modules/notes/components/SafeMarkdownRenderer.tsx` (renders `safeMarkdown.ts` AST; renders interactive Task/Habit pills that toggle status or jump to Task/Habit OS on click; renders encrypted `med_` images lazily; optional LaTeX math block when `notes.latexMath` ON)
* `src/modules/notes/components/NoteInspectorSidebar.tsx` (Outline H1–H3 jump, Backlinks panel, Revision History restore viewer, Local Graph slot)
* `src/modules/notes/components/TemplateManagerModal.tsx` (CRUD for custom templates gated by `notes.templates`)

### Exact Implementation Spec
1. When `runtime === 'web'`, display a subtle dismissible banner inside the image upload control: *"Browser storage limits require compressed media. Download the native Desktop or Android app for uncompressed originals."*
2. Editor footer shows live `wordCount`, `readingTimeMin`, auto-save indicator (`"Draft (not saved yet)"` → `"Saving..."` → `"Saved"`), and Zen Writing Fullscreen button.
3. Typing inside the Markdown editor MUST have **0ms animation overhead**.

### Hard Task Gate (`T6.3`)
```bash
test -f src/modules/notes/NotesOSModule.tsx && test -f src/modules/notes/components/HybridMarkdownEditor.tsx && test -f src/modules/notes/components/SafeMarkdownRenderer.tsx
! grep -rn "dangerouslySetInnerHTML\|innerHTML" src/modules/notes/
npm run typecheck && npm run lint && npm test
```

---

## T6.4: Bidirectional Multi-Note Linking & Clean `.md` ZIP Export/Import

### Exact Files to Create / Edit
* `src/modules/notes/components/LinkedNotesSection.tsx` (reusable component supporting **multiple linked notes** per Task or Habit: search & link existing notes, `"+ Create Linked Note"`, click any chip to jump to Notes OS — or open in Desktop Split-View when `ui.desktopSplitView` is ON!)
* `src/core/notes/markdownZipInterop.ts` (dynamically imports `fflate` to export all notes + folder hierarchy as clean `.md` files with YAML frontmatter in a `.zip`, and import `.md` / `.zip` folders back into Notes OS — supporting BOTH encrypted vault backup and unencrypted Markdown portability!)
* `src/modules/tasks/components/TaskDetailDrawer.tsx` (mount `<LinkedNotesSection entityType="task" entityId={task.id} />`)
* `src/modules/habits/components/HabitDetailDrawer.tsx` (mount `<LinkedNotesSection entityType="habit" entityId={habit.id} />`)
* `src/core/events/orchestrator.ts` (handle `'nav:jump_to_entity'` for cross-OS Task ↔ Note ↔ Habit jumps & Split-View)

### Hard Task Gate (`T6.4`)
```bash
test -f src/modules/notes/components/LinkedNotesSection.tsx && test -f src/core/notes/markdownZipInterop.ts
grep -q "LinkedNotesSection" src/modules/tasks/components/TaskDetailDrawer.tsx
grep -q "LinkedNotesSection" src/modules/habits/components/HabitDetailDrawer.tsx
npm run typecheck && npm run lint && npm test
```

---

## T6.5: Custom HTML5 Canvas Unified Knowledge Graph (Global & Local)

### Exact Files to Create / Edit
* `src/core/graph/graphIndex.ts` (pure graph builder collecting nodes for Notes, Tasks, Projects, Habits, Tags and edges from `entity_links`, project ownership, and shared tags; plus `extractLocalSubgraph(graph, centerId, hops: 1 | 2)`)
* `src/modules/notes/components/KnowledgeGraphCanvas.tsx` (lightweight HTML5 `<canvas>` 2D force-directed physics loop that cools down and stops RAF once settled so CPU = 0% at rest! Supports pan, zoom, entity-type filter checkboxes, node click preview card, double-click jump to entity, distinct colors/shapes per entity type, High-Contrast safe)
* `src/modules/notes/components/NoteInspectorSidebar.tsx` (embed 1-hop/2-hop Local Graph tab gated by `notes.knowledgeGraph`)
* `src/App.tsx` (wire lazy `NotesOSModule` and extend `searchIndex.ts` with Note full-text search)

### Hard Phase 06 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/core/graph/graphIndex.ts && test -f src/modules/notes/components/KnowledgeGraphCanvas.tsx
grep -q "NotesOSModule" src/App.tsx
! grep -rn "d3\|cytoscape\|three" package.json
npm run typecheck && npm run lint && npm test && npm run build
```
