# Phase 06 (Notes OS & Unified Knowledge Graph) — Zero-Guesswork Surgical Fix Prompt for Helium

> **Target Commit:** `e49c05a` (`feat(notes): complete Phase 06 Notes OS & Unified Knowledge Graph`)  
> **Scope:** Fix **4 QA blockers** across `package-lock.json` / `bun.lock`, `KnowledgeGraphCanvas.tsx`, `NotesOSModule.tsx`, `useNoteStore.ts` + `HybridMarkdownEditor.tsx`, and `TrashBinView.tsx`. Keep every touched file strictly under the **350-line hard cap** (`npm run check:lines`).

---

## Fix 1 — Remove `bun.lock` & Sync `package-lock.json` (CI Blocker)

`package.json` added `"fflate": "^0.8.4"` via `bun`, creating `bun.lock` without updating `package-lock.json`. GitHub Actions CI (`npm ci`) and `npm run typecheck` fail on any npm install with `TS2307: Cannot find module 'fflate'`.

### Exact Commands
```bash
rm -f bun.lock
npm install
```
Verify `package-lock.json` now contains `fflate` and `git status` shows `bun.lock` deleted.

---

## Fix 2 — `src/modules/notes/components/KnowledgeGraphCanvas.tsx` (Pan & Zoom Frozen After Settle)

Once the force-directed physics loop cools down (`alpha < 0.015`) and stops `requestAnimationFrame` (0% CPU at rest), `onPointerMove` and `onWheel` mutate `viewRef.current` without redrawing the canvas, making pan and zoom completely unresponsive.

### Exact Changes
1. Add `const drawRef = useRef<(() => void) | null>(null);` alongside `simNodesRef`.
2. Add `moved: false` to `viewRef`:
   ```ts
   const viewRef = useRef({ ox: 0, oy: 0, scale: 1, dragging: false, moved: false, lx: 0, ly: 0 });
   ```
3. Inside the `useEffect` right after `const draw = () => { ... };`, assign `drawRef.current = draw;`. In the `useEffect` cleanup, add `drawRef.current = null;`.
4. Update the pointer/wheel handlers so panning and zooming immediately trigger a single redraw without restarting RAF, and panning doesn't accidentally trigger node selection:
   ```ts
   const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
     viewRef.current.dragging = true;
     viewRef.current.moved = false;
     viewRef.current.lx = e.clientX;
     viewRef.current.ly = e.clientY;
   };
   const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
     if (!viewRef.current.dragging) return;
     const dx = e.clientX - viewRef.current.lx;
     const dy = e.clientY - viewRef.current.ly;
     if (Math.abs(dx) > 2 || Math.abs(dy) > 2) viewRef.current.moved = true;
     viewRef.current.ox += dx;
     viewRef.current.oy += dy;
     viewRef.current.lx = e.clientX;
     viewRef.current.ly = e.clientY;
     drawRef.current?.();
   };
   const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
     const wasMoved = viewRef.current.moved;
     viewRef.current.dragging = false;
     viewRef.current.moved = false;
     if (wasMoved) return;
     const hit = hitTest(e.clientX, e.clientY);
     if (hit) setSelected(hit);
   };
   const onWheel = (e: WheelEvent<HTMLCanvasElement>) => {
     const factor = e.deltaY < 0 ? 1.1 : 0.9;
     viewRef.current.scale = Math.max(0.4, Math.min(2.8, viewRef.current.scale * factor));
     drawRef.current?.();
   };
   ```

---

## Fix 3 — Auto-Lock Dialog Guards & Image Attach `(pending)` Stub Cleanup

### 3A. `src/modules/notes/NotesOSModule.tsx`
1. In `handleImportMdZip` (lines 104–113), wrap `bridge.files.pickImportFile` in `beginSystemDialog()` / `finally { endSystemDialog(); }` and pass dot-prefixed extensions `['.md', '.markdown', '.zip']`:
   ```ts
   const handleImportMdZip = async () => {
     const bridge = await getPlatformBridge();
     bridge.dialogs.beginSystemDialog();
     try {
       const picked = await bridge.files.pickImportFile(['.md', '.markdown', '.zip']);
       if (!picked) return;
       const imported = await importMarkdownOrZip(picked.name, picked.bytes);
       for (const item of imported) {
         await upsertImportedNote(item.title, item.contentMd, item.folderName, item.dateKey);
       }
       pushToast({ message: `Imported ${imported.length} Markdown note${imported.length === 1 ? '' : 's'}.`, tone: 'success' });
     } finally {
       bridge.dialogs.endSystemDialog();
     }
   };
   ```

### 3B. `src/stores/useNoteStore.ts` & `src/modules/notes/components/HybridMarkdownEditor.tsx`
Attaching an image to an unpersisted draft currently writes `![file.name](pending)` into the note and then `HybridMarkdownEditor` appends a second `![saved.fileName](saved.id)` tag, leaving a broken `(pending)` image stub in the note.

1. In `src/stores/useNoteStore.ts` (`attachMediaToActiveNote`, lines 239–248), replace the `(pending)` stub with clean pre-generated `noteId` promotion:
   ```ts
   attachMediaToActiveNote: async (file) => {
     const dek = getDek();
     const draft = get().activeDraft;
     if (!dek || !draft) return null;
     const noteId = draft.noteId ?? createEntityId('not');
     const record = await saveProcessedMediaInDb(dek, noteId, file, useSettingsStore.getState().settings.mediaCompressionDesktopMobile);
     if (!draft.isPersisted) {
       const contentMd = `![${record.fileName}](${record.id})\n`;
       const note = buildNoteRecord(noteId, draft.title, draft.folderId, contentMd, draft.dateKey);
       await putEncrypted(dek, 'notes', note);
       set((s) => ({
         notes: [note, ...s.notes],
         activeNoteId: note.id,
         activeDraft: { ...draft, contentMd, isPersisted: true, noteId: note.id },
         mediaById: { ...s.mediaById, [record.id]: record },
         saveStatus: 'saved',
       }));
       eventBus.emit('note:saved', { noteId: note.id, contentMd });
       return record;
     }
     set((s) => ({ mediaById: { ...s.mediaById, [record.id]: record } }));
     return record;
   },
   ```
2. In `src/modules/notes/components/HybridMarkdownEditor.tsx`:
   - In `handleFileChange` (lines 111–122), capture `const wasPersisted = draft.isPersisted;` before `await attachMediaToActiveNote(file)`, and only call `insertAtCursor(\`\n\n\`)` when `wasPersisted` is `true` (since unpersisted drafts already received the image markdown on creation!).
   - Wrap the image picker trigger with the system dialog lock guard (`getPlatformBridge().then((b) => b.dialogs.beginSystemDialog())` before `fileInputRef.current?.click()`, and `endSystemDialog()` in `handleFileChange` + a one-shot `window.addEventListener('focus', ..., { once: true })` fallback when the picker is cancelled).

---

## Fix 4 — `src/modules/settings/TrashBinView.tsx` (Re-Hydrate Notes Store on Restore)

Soft-deleted Notes appear in Trash Bin and restore in IndexedDB, but `useNoteStore` is never re-hydrated, so restored notes stay invisible until vault lock/unlock.

### Exact Changes
1. Import `useNoteStore` from `'../../stores/useNoteStore'`.
2. Pull `const hydrateNotes = useNoteStore((s) => s.hydrate);` inside `TrashBinView`.
3. Call `await hydrateNotes(dek);` inside `handleRestore` alongside `hydrateTasks`, `hydrateHabits`, and `hydrateCalendar`.

---

## Verification & Commit Gate (MUST RUN & PASS)
1. Run:
   ```bash
   npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build
   ```
2. Confirm all 5 checks pass with **0 errors, 0 warnings, 0 files > 350 lines**, and `bun.lock` is removed while `package-lock.json` is updated.
3. Append a 1-line Phase 06 QA Fix entry to `memory/CHANGELOG.md`.
4. Commit and push to `origin/main`:
   ```bash
   git add -A && git commit -m "fix(notes): sync package-lock for fflate, fix graph pan/zoom, media attach stub, and trash restore" && git push origin main
   ```
