import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold, BookOpen, Calendar, CheckSquare, ChevronDown, ChevronLeft, ChevronRight,
  Code, Download, FileText, Film, Folder, Heading1, Heading2, HelpCircle,
  Highlighter, ImageIcon, Italic, Link2, List, ListOrdered, ListTodo, ListTree, Loader2,
  Lock, Maximize2, Mic, Minimize2, Minus, PanelLeft, PanelLeftClose, Pin, Plus, Quote,
  Sparkles, Square, Strikethrough, Trash2, Underline,
} from "lucide-react";
import { LIFE_LOG_PROJECT_ID, type Attachment, type Note } from "../types";
import { useApp } from "../store";
import { useContextualSidebar } from "../context/ContextualSidebarContext";
import { resolveUiEngine } from "../utils/useApplyTheme";
import { deleteFromDb } from "../db/database";
import { decryptText, encryptText } from "../utils/crypto";
import { getActiveVaultKey } from "../security/masterKey";
import { addDaysIso, download, extractWikiLinks, fmtClock, fmtDayShort, fmtDur, fmtNoteName, isoDate, todayIso, trackedByDay, uid } from "../utils/core";
import { applyLinePrefix, applyWrap, renderMarkdown } from "../utils/markdown";
import { consumeDailyNote } from "../utils/nav";
import { Btn, Modal, Select, TextInput, cn } from "../components/ui";
import { MentionAutocomplete } from "../components/MentionAutocomplete";
import { NoteSidebarTree } from "../components/notes/NoteSidebarTree";
import { ActionButton, EmptyState, SlideDrawer, Surface } from "../ui/primitives";
import { HoldToConfirmButton, SlidingPillTabs } from "../ui/MotionPrimitives";

interface Draft { title: string; text: string }
const MAX_ATTACH = 50 * 1024 * 1024;
const isoOf = (ts: number) => isoDate(new Date(ts));

function fileToDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(f);
  });
}

export function NotesView() {
  const { state, set, toast, confirm, openTaskDialog, view, setView, setPendingProjectFilterId, pendingNoteId, setPendingNoteId } = useApp();
  const [isDesktopLg, setIsDesktopLg] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktopLg(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  const today = todayIso();
  const [folderSel, setFolderSel] = useState("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft>({ title: "", text: "" });
  const [editingFolder, setEditingFolder] = useState<{ id: string; name: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("lifelog.notes.expandedFolders");
      if (saved) return JSON.parse(saved);
    } catch {}
    return { "f-daily": true };
  });

  const [popped, setPopped] = useState(false);
  const [preview, setPreview] = useState<"write" | "split" | "preview">("write");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [recSec, setRecSec] = useState<number | null>(null);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [showDailySummary, setShowDailySummary] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number; text: string } | null>(null);
  const [slashState, setSlashState] = useState({ active: false, triggerIdx: -1, filter: "", selectedIdx: 0 });

  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const recTimer = useRef<number | null>(null);
  const loadedFor = useRef<string | null>(null);
  const dirty = useRef(false);
  const lastSavedTs = useRef(0);
  const prevSelId = useRef<string | null>(null);
  const lastLoadedUpdatedAt = useRef(0);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const selIdRef = useRef(selId);
  selIdRef.current = selId;

  const toggleFolderExpand = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = { ...prev, [folderId]: !prev[folderId] };
      try { localStorage.setItem("lifelog.notes.expandedFolders", JSON.stringify(next)); } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (pendingNoteId) {
      setFolderSel("all");
      setTagFilter(null);
      setSelId(pendingNoteId);
      setPendingNoteId(null);
      return;
    }
    const requested = consumeDailyNote();
    const targetIso = requested ?? today;
    const existing = state.notes.find((n) => n.daily && n.day === targetIso);
    if (existing) setSelId(existing.id);
    else if (requested) setSelId(`draft-daily-${requested}`);
    else if (!selId) setSelId(`draft-daily-${today}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingNoteId]);

  useEffect(() => {
    const handler = () => setDrawerOpen(true);
    window.addEventListener("lifelog:open-notes-drawer", handler);
    return () => window.removeEventListener("lifelog:open-notes-drawer", handler);
  }, []);

  const flushSave = async () => {
    const curId = selIdRef.current;
    if (!curId || !dirty.current) return;
    const curDraft = draftRef.current;
    if (!curDraft.text.trim() && (!curDraft.title.trim() || curDraft.title === fmtNoteName(today))) {
      dirty.current = false;
      return;
    }
    dirty.current = false;
    const saveTs = Date.now();
    try {
      const key = await getActiveVaultKey();
      const blob = await encryptText(key, curDraft.text);
      lastLoadedUpdatedAt.current = saveTs;
      lastSavedTs.current = saveTs;
      const effectiveTitle = curDraft.title.trim() || fmtNoteName(curId.replace("draft-daily-", "") || today);
      const outlinks = Array.from(new Set(extractWikiLinks(curDraft.text).filter((l) => l.type === "note").map((l) => l.target)));

      if (curId.startsWith("draft-daily-")) {
        const dayIso = curId.replace("draft-daily-", "") || today;
        const newId = uid();
        const newNote: Note = {
          id: newId, title: effectiveTitle, folderId: "f-daily", createdAt: saveTs, updatedAt: saveTs,
          blob, daily: true, day: dayIso, outlinks,
        };
        set((s) => ({ ...s, notes: [newNote, ...s.notes] }));
        selIdRef.current = newId;
        loadedFor.current = newId;
        setSelId(newId);
      } else {
        set((s) => ({
          ...s,
          notes: s.notes.map((n) => (n.id === curId ? { ...n, title: effectiveTitle || n.title, blob, outlinks, updatedAt: saveTs } : n)),
        }));
      }
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 1800);
    } catch {}
  };

  useEffect(() => () => { flushSave(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (prevSelId.current && prevSelId.current !== selId && dirty.current) flushSave();
    const isSwitching = prevSelId.current !== selId;
    prevSelId.current = selId;
    if (!selId) return;

    const note = !selId.startsWith("draft-daily-") ? state.notes.find((n) => n.id === selId) : null;
    const isRemote = !dirty.current && note && note.updatedAt > (lastLoadedUpdatedAt.current || 0) && note.updatedAt > (lastSavedTs.current || 0);
    if (isSwitching || loadedFor.current !== selId || isRemote) {
      if (selId.startsWith("draft-daily-")) {
        loadedFor.current = selId;
        dirty.current = false;
        setDraft({ title: fmtNoteName(selId.replace("draft-daily-", "") || today), text: "" });
        setPreview("write");
        return;
      }
      if (!note) return;
      loadedFor.current = selId;
      lastLoadedUpdatedAt.current = note.updatedAt;
      dirty.current = false;
      setDraft({ title: note.title, text: "" });
      getActiveVaultKey().then((k) => decryptText(k, note.blob)).then((text) => {
        setDraft((d) => (loadedFor.current === selId ? { ...d, text } : d));
        if (loadedFor.current === selId && isSwitching) setPreview(text.trim() ? "preview" : "write");
      });
    }
  }, [selId, state.notes, today]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selId || loadedFor.current !== selId || !dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(() => { flushSave(); }, 700);
    return () => clearTimeout(t);
  }, [draft.title, draft.text, selId]);

  const stopRecording = (save = true) => {
    const rec = recRef.current;
    if (recTimer.current) { clearInterval(recTimer.current); recTimer.current = null; }
    setRecSec(null);
    recRef.current = null;
    if (rec && rec.state !== "inactive") { if (save) rec.stop(); else rec.onstop = null; }
  };
  useEffect(() => () => { stopRecording(false); }, []);

  const notes = useMemo(() => {
    let list = state.notes;
    if (folderSel !== "all") list = list.filter((n) => n.folderId === folderSel);
    if (tagFilter) list = list.filter((n) => (n.tags ?? []).some((tg) => tg.toLowerCase() === tagFilter.toLowerCase()));
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((n) => n.title.toLowerCase().includes(q) || (n.tags ?? []).some((tg) => tg.toLowerCase().includes(q.replace(/^#/, ""))));
    return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);
  }, [state.notes, folderSel, tagFilter, query]);

  const selNote = useMemo(() => {
    if (!selId) return undefined;
    if (selId.startsWith("draft-daily-")) {
      const dayIso = selId.replace("draft-daily-", "") || today;
      return { id: selId, title: draft.title || fmtNoteName(dayIso), folderId: "f-daily", createdAt: Date.now(), updatedAt: Date.now(), blob: { plain: "" }, daily: true, day: dayIso } as Note;
    }
    return state.notes.find((n) => n.id === selId);
  }, [selId, draft.title, state.notes, today]);

  const folders = useMemo(() => [...state.folders].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || a.name.localeCompare(b.name)), [state.folders]);
  const allNoteTags = useMemo(() => Array.from(new Set(state.notes.flatMap((n) => n.tags ?? []))).sort(), [state.notes]);
  const linkedTasks = useMemo(() => state.tasks.filter((t) => t.linkedNoteIds?.includes(selId ?? "")), [state.tasks, selId]);
  const incomingNoteMentions = useMemo(() => {
    if (!selNote?.title.trim()) return [];
    const target = selNote.title.trim().toLowerCase();
    return state.notes.filter((n) => n.id !== selNote.id && (n.outlinks?.some((o) => o.toLowerCase() === target) || (selNote.day && n.outlinks?.includes(selNote.day))));
  }, [state.notes, selNote]);

  const headingOutline = useMemo(() => {
    const lines = draft.text.split("\n");
    const items: { level: number; text: string; line: number }[] = [];
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(#{1,3})\s+(.+)$/);
      if (m) items.push({ level: m[1].length, text: m[2].trim(), line: i });
    }
    return items;
  }, [draft.text]);

  const scrollToHeading = useCallback((item: { text: string; line: number }) => {
    const ta = taRef.current;
    if (ta && (preview === "write" || preview === "split")) {
      const lines = draftRef.current.text.split("\n");
      const pos = lines.slice(0, item.line).reduce((acc, l) => acc + l.length + 1, 0);
      ta.focus();
      ta.setSelectionRange(pos, pos);
      const lineHeight = 26;
      ta.scrollTop = Math.max(0, item.line * lineHeight - 60);
    }
    const previewEl = document.querySelector<HTMLElement>("[data-note-preview]");
    if (previewEl && (preview === "preview" || preview === "split")) {
      const headings = Array.from(previewEl.querySelectorAll<HTMLElement>("h1,h2,h3"));
      const match = headings.find((h) => (h.textContent ?? "").trim().toLowerCase() === item.text.toLowerCase());
      match?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [preview]);

  const dailySummary = useMemo(() => {
    if (!selNote?.daily || !selNote?.day) return null;
    const day = selNote.day;
    const tasks = state.tasks.filter((t) => (state.settings.showLifeLogProject !== false || t.projectId !== LIFE_LOG_PROJECT_ID) && (t.due === day || t.timeBlocks?.some((b) => b.date === day)));
    const focusMin = Math.round(trackedByDay(state.sessions).get(day) ?? 0);
    return { tasks, doneCount: tasks.filter((t) => t.done).length, totalCount: tasks.length, focusMin };
  }, [selNote?.daily, selNote?.day, state.tasks, state.sessions, state.settings.showLifeLogProject]);

  const createNote = (folderOverride?: string) => {
    const id = uid();
    const folderId = folderOverride ?? (folderSel !== "all" ? folderSel : state.folders.find((f) => f.id !== "f-daily")?.id ?? "f-daily");
    set((s) => ({ ...s, notes: [{ id, title: "Untitled note", folderId, createdAt: Date.now(), updatedAt: Date.now(), blob: { plain: "" }, daily: false, day: null }, ...s.notes] }));
    loadedFor.current = null;
    setPreview("write");
    setSelId(id);
    setDrawerOpen(false);
    toast("Note created — encrypted as you type", "ok");
  };

  const deleteNote = async (n: Note) => {
    const ok = await confirm({ title: "Delete note", body: `“${n.title || "Untitled note"}” will be permanently deleted.`, confirmLabel: "Delete note", danger: true, compact: true });
    if (!ok) return;
    const now = Date.now();
    set((s) => ({ ...s, notes: s.notes.filter((x) => x.id !== n.id), deleted: { ...s.deleted, notes: { ...(s.deleted?.notes ?? {}), [n.id]: now } } }));
    deleteFromDb("notes", n.id).catch(() => {});
    if (selId === n.id) {
      setSelId(state.notes.find((x) => x.id !== n.id)?.id ?? null);
      loadedFor.current = null;
    }
    toast("Note deleted", "warn");
  };

  const onMediaFile = async (f: File | undefined, kind: "image" | "video") => {
    if (!f || !selId) return;
    if (f.size > MAX_ATTACH) return toast("Attachment exceeds 50 MB limit", "err");
    const dataUrl = await fileToDataUrl(f);
    const att: Attachment = { id: uid(), kind, name: f.name, dataUrl, size: f.size, createdAt: Date.now() };
    set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selId ? { ...n, attachments: [...(n.attachments ?? []), att], updatedAt: Date.now() } : n)) }));
    toast("Attached & encrypted with note", "ok");
  };

  const startRecording = async () => {
    if (recRef.current || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return toast("Audio recording unavailable", "err");
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        const dataUrl = await fileToDataUrl(new File([blob], "recording.webm", { type: blob.type }));
        if (!selId) return;
        const att: Attachment = { id: uid(), kind: "audio", name: `Voice note · ${fmtClock(Date.now())}`, dataUrl, size: blob.size, createdAt: Date.now() };
        set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selId ? { ...n, attachments: [...(n.attachments ?? []), att], updatedAt: Date.now() } : n)) }));
      };
      recRef.current = rec;
      setRecSec(0);
      recTimer.current = window.setInterval(() => setRecSec((s) => (s === null ? s : s + 1)), 1000);
      rec.start(250);
    } catch {
      toast("Microphone permission denied", "err");
    }
  };

  const wrap = (b: string, a: string) => { if (taRef.current) applyWrap(taRef.current, b, a, (v) => { setDraft((d) => ({ ...d, text: v })); dirty.current = true; }); };
  const prefix = (p: string) => { if (taRef.current) applyLinePrefix(taRef.current, p, (v) => { setDraft((d) => ({ ...d, text: v })); dirty.current = true; }); };

  const slashCommands = useMemo(() => {
    const todaysTasks = state.tasks.filter(
      (t) =>
        (state.settings.showLifeLogProject !== false || t.projectId !== LIFE_LOG_PROJECT_ID) &&
        ((t.due && t.due <= today) || t.timeBlocks?.some((b) => b.date === today))
    );
    const tasksBlock =
      todaysTasks.length > 0
        ? todaysTasks.map((t) => `- [${t.done ? "x" : " "}] ${t.title}`).join("\n") + "\n"
        : "- [ ] No tasks scheduled for today\n";
    return [
      { id: "h1", label: "Heading 1", hint: "# Section", insert: "# ", icon: Heading1 },
      { id: "h2", label: "Heading 2", hint: "## Subsection", insert: "## ", icon: Heading2 },
      { id: "todo", label: "Checklist", hint: "- [ ] Item", insert: "- [ ] ", icon: CheckSquare },
      { id: "tasks", label: "Insert Today's Tasks", hint: `${todaysTasks.length} tasks`, insert: `## Today's Tasks\n${tasksBlock}`, icon: ListTodo },
      { id: "callout", label: "Quote", hint: "> Note", insert: "> ", icon: Quote },
      { id: "code", label: "Code Block", hint: "```", insert: "```\n\n```", icon: Code },
      { id: "hr", label: "Divider", hint: "---", insert: "---\n", icon: Minus },
      { id: "wiki", label: "Wiki Link", hint: "[[Note]]", insert: "[[", icon: Link2 },
    ];
  }, [state.tasks, state.settings.showLifeLogProject, today]);

  const filteredSlash = useMemo(
    () => (slashState.active ? slashCommands.filter((c) => c.label.toLowerCase().includes(slashState.filter.toLowerCase()) || c.id.includes(slashState.filter.toLowerCase())) : []),
    [slashCommands, slashState.active, slashState.filter]
  );

  const applySlash = (cmd: (typeof slashCommands)[number]) => {
    const ta = taRef.current;
    if (!ta || slashState.triggerIdx < 0) return;
    const caret = ta.selectionStart ?? slashState.triggerIdx + 1 + slashState.filter.length;
    const nextText = draft.text.slice(0, slashState.triggerIdx) + cmd.insert + draft.text.slice(caret);
    setDraft((d) => ({ ...d, text: nextText }));
    dirty.current = true;
    setSlashState({ active: false, triggerIdx: -1, filter: "", selectedIdx: 0 });
  };

  const createTaskFromSelection = () => {
    if (!selectionRange?.text.trim() || !selNote) return;
    const title = selectionRange.text.trim().replace(/\s+/g, " ").slice(0, 120);
    const proj = state.projects.find((p) => p.id !== LIFE_LOG_PROJECT_ID)?.id ?? "work";
    const linkedNoteIds = selNote.id.startsWith("draft-daily-") ? [] : [selNote.id];
    set((s) => ({
      ...s,
      tasks: [
        { id: uid(), projectId: proj, title, notes: `From note: ${selNote.title}`, emoji: null, priority: "medium", tags: [], estimateMin: 30, due: today, dueTime: null, durationMin: 0, snoozedUntil: null, done: false, doneAt: null, createdAt: Date.now(), subtasks: [], recurrence: null, completions: [], privateNote: null, linkedNoteIds },
        ...s.tasks,
      ],
    }));
    const nextText = draft.text.slice(0, selectionRange.end) + ` [[@${title}]]` + draft.text.slice(selectionRange.end);
    setDraft((d) => ({ ...d, text: nextText }));
    dirty.current = true;
    setSelectionRange(null);
    toast(`Created linked task "${title}"`, "ok");
  };

  const sidebarProps = {
    notes,
    allNotes: state.notes,
    folders,
    allNoteTags,
    selId,
    folderSel,
    setFolderSel,
    tagFilter,
    setTagFilter,
    query,
    setQuery,
    selFolderId: selNote?.folderId,
    expandedFolders,
    toggleFolderExpand,
    draftTitle: draft.title,
    today,
    onSelectNote: (id: string) => { loadedFor.current = null; setSelId(id); setDrawerOpen(false); },
    onCreateNote: () => createNote(),
    onCreateNoteInFolder: (fid: string) => { setExpandedFolders((p) => ({ ...p, [fid]: true })); createNote(fid); },
    onDeleteNote: deleteNote,
    onTogglePinNote: (n: Note) => set((s) => ({ ...s, notes: s.notes.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)) })),
    onAddFolder: (name: string) => set((s) => ({ ...s, folders: [...s.folders, { id: uid(), name }] })),
    onEditFolder: (f: { id: string; name: string }) => setEditingFolder(f),
    onDeleteFolder: async (id: string) => {
      const ok = await confirm({ title: "Delete folder", body: "Notes inside stay in All Notes.", confirmLabel: "Delete", danger: true, compact: true });
      if (!ok) return;
      set((s) => ({ ...s, folders: s.folders.filter((x) => x.id !== id), notes: s.notes.map((n) => (n.folderId === id ? { ...n, folderId: "f-daily" } : n)) }));
      if (folderSel === id) setFolderSel("all");
    },
    onTogglePinFolder: (id: string, pinned?: boolean) => set((s) => ({ ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, pinned: !pinned } : f)) })),
  };

  const bentoTakeover =
    view === "notes" &&
    resolveUiEngine(state.settings.uiEngine) === "bento" &&
    isDesktopLg;
  const handleSidebarBack = useCallback(() => setView("dashboard"), [setView]);
  const sidebarTreeNode = useMemo(
    () => <NoteSidebarTree {...sidebarProps} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      notes,
      state.notes,
      folders,
      allNoteTags,
      selId,
      folderSel,
      tagFilter,
      query,
      selNote?.folderId,
      expandedFolders,
      draft.title,
      today,
    ]
  );
  useContextualSidebar(bentoTakeover, {
    id: "notes-folders",
    title: "Notes",
    onBack: handleSidebarBack,
    content: sidebarTreeNode,
  });

  const navigateDaily = (iso: string) => {
    const existing = state.notes.find((n) => n.daily && n.day === iso);
    loadedFor.current = null;
    setSelId(existing ? existing.id : `draft-daily-${iso}`);
  };

  const renderEditor = (popout: boolean) => {
    if (!selNote) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <EmptyState icon={Lock} title="No note selected" description="Select an encrypted note or create a new one." ctaLabel="New Note" onCta={() => createNote()} />
        </div>
      );
    }
    const words = draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0;
    const readMin = Math.max(1, Math.ceil(words / 200));
    const folderName = state.folders.find((f) => f.id === selNote.folderId)?.name ?? "Notes";
    const noteDate = selNote.daily && selNote.day ? `Daily · ${fmtDayShort(selNote.day)}` : `${fmtDayShort(isoOf(selNote.updatedAt))} ${fmtClock(selNote.updatedAt)}`;

    return (
      <div className={cn("flex min-h-0 flex-1 flex-col w-full min-w-0", popout && "h-full")}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)] shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <ActionButton variant="secondary" size="sm" onClick={() => setDrawerOpen(true)} className="md:hidden shrink-0">
              <PanelLeft size={14} /> Notes ({notes.length})
            </ActionButton>
            <div className="hidden sm:flex items-center gap-1.5 min-w-0 text-[12px] text-[var(--mut)]">
              <span className="truncate max-w-[110px] font-medium">{folderName}</span>
              <span className="opacity-50">/</span>
              <span className="truncate max-w-[180px] font-semibold text-[var(--text)]">{draft.title || selNote.title || "Untitled"}</span>
            </div>
            <span className="hidden lg:inline-flex items-center gap-1 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[10.5px] font-mono tabular-nums text-[var(--mut)] shrink-0">
              {words}w · {readMin} min read
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[10.5px] font-mono text-[var(--ok)] shrink-0">
              {saveState === "saving" ? <><Loader2 size={10} className="animate-spin text-[var(--warn)]" /> Saving</> : <><Lock size={10} /> AES-256</>}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <SlidingPillTabs<"write" | "split" | "preview">
              layoutId="notes-mode-tabs"
              value={preview}
              onChange={setPreview}
              tabs={[
                { id: "write", label: "Write" },
                { id: "split", label: "Split" },
                { id: "preview", label: "Read" },
              ]}
            />
            {!popout && (
              <>
                <button
                  type="button"
                  onClick={() => setZenMode((v) => !v)}
                  title={zenMode ? "Exit Zen Mode" : "Zen Mode (hide sidebars)"}
                  aria-pressed={zenMode}
                  className={cn(
                    "hidden md:inline-flex p-2 rounded-[8px] hover:bg-[var(--panel2)] cursor-pointer",
                    zenMode ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  <PanelLeftClose size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOpen((v) => !v)}
                  title={inspectorOpen ? "Hide Inspector" : "Show Outline & Backlinks"}
                  aria-pressed={inspectorOpen}
                  className={cn(
                    "hidden xl:inline-flex p-2 rounded-[8px] hover:bg-[var(--panel2)] cursor-pointer",
                    inspectorOpen && !zenMode ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  <ListTree size={15} />
                </button>
              </>
            )}
            <button type="button" onClick={() => setShowCheatsheet(true)} title="Shortcuts" className="p-2 rounded-[8px] text-[var(--mut)] hover:text-[var(--accent)] hover:bg-[var(--panel2)] cursor-pointer"><HelpCircle size={15} /></button>
            <button type="button" onClick={() => download(`${(draft.title || "Note").replace(/[\\/:*?"<>|]/g, "_")}.md`, draft.text, "text/markdown")} title="Export .md" className="p-2 rounded-[8px] text-[var(--mut)] hover:text-[var(--accent)] hover:bg-[var(--panel2)] cursor-pointer"><Download size={15} /></button>
            <button type="button" onClick={() => set((s) => ({ ...s, notes: s.notes.map((x) => (x.id === selNote.id ? { ...x, pinned: !x.pinned } : x)) }))} title="Pin" className="p-2 rounded-[8px] hover:bg-[var(--panel2)] cursor-pointer" style={{ color: selNote.pinned ? "var(--accent)" : "var(--mut)" }}><Pin size={15} /></button>
            <button type="button" onClick={() => setPopped((v) => !v)} title="Full screen" className="hidden sm:inline-flex p-2 rounded-[8px] text-[var(--mut)] hover:bg-[var(--panel2)] cursor-pointer">{popout ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
            <button type="button" onClick={() => deleteNote(selNote)} title="Delete" className="p-2 rounded-[8px] text-[var(--mut)] hover:text-[var(--danger)] hover:bg-[var(--panel2)] cursor-pointer"><Trash2 size={15} /></button>
            <ActionButton variant="primary" size="sm" onClick={() => createNote()}><Plus size={13} /> New</ActionButton>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className={cn("mx-auto w-full flex flex-col min-h-full px-2 sm:px-5 pt-4 pb-8", preview === "split" ? "max-w-none" : preview === "preview" ? "max-w-[74ch]" : "max-w-[740px]")}>
            {selNote.daily && selNote.day && (
              <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                <button type="button" onClick={() => navigateDaily(addDaysIso(selNote.day!, -1))} className="chip cursor-pointer"><ChevronLeft size={12} /> Yesterday</button>
                <button type="button" onClick={() => navigateDaily(today)} className={cn("chip cursor-pointer font-semibold", selNote.day === today && "!bg-[var(--accent)] !text-[var(--on-accent)] !border-[var(--accent)]")}>Today</button>
                <button type="button" onClick={() => navigateDaily(addDaysIso(selNote.day!, 1))} className="chip cursor-pointer">Tomorrow <ChevronRight size={12} /></button>
              </div>
            )}

            <input
              type="text"
              value={draft.title}
              onChange={(e) => { setDraft((d) => ({ ...d, title: e.target.value })); dirty.current = true; }}
              placeholder="Note title"
              className="ll-page-title w-full bg-transparent border-none outline-none text-[28px] sm:text-[34px] leading-tight placeholder:text-[var(--mut)]/40"
            />

            <div className="mt-2.5 flex items-center gap-2 flex-wrap pb-3 border-b border-[var(--line)] text-[11px] text-[var(--mut)]">
              <Select
                size="sm"
                value={selNote.folderId}
                onChange={(folderId) => {
                  if (selNote.id.startsWith("draft-daily-")) return;
                  set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selNote.id ? { ...n, folderId, updatedAt: Date.now() } : n)) }));
                }}
                options={state.folders.map((f) => ({ value: f.id, label: f.name, icon: f.id === "f-daily" ? <Calendar size={12} /> : <Folder size={12} /> }))}
              />
              <span className="chip font-mono tabular-nums">{noteDate}</span>
              <span className="chip font-mono tabular-nums"><BookOpen size={11} /> {words}w</span>
              {!selNote.id.startsWith("draft-daily-") && (
                <>
                  {(selNote.tags ?? []).map((tg) => (
                    <span key={tg} className="chip">
                      <button type="button" onClick={() => setTagFilter((c) => (c === tg ? null : tg))} className="cursor-pointer">#{tg}</button>
                      <button type="button" onClick={() => set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selNote.id ? { ...n, tags: (n.tags ?? []).filter((x) => x !== tg) } : n)) }))} className="ml-1 opacity-60 hover:opacity-100 cursor-pointer">×</button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newTagInput.trim()) {
                        e.preventDefault();
                        const clean = newTagInput.trim().replace(/^#/, "");
                        if (clean) set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selNote.id ? { ...n, tags: Array.from(new Set([...(n.tags ?? []), clean])) } : n)) }));
                        setNewTagInput("");
                      }
                    }}
                    placeholder="+ #tag"
                    className="w-[70px] bg-transparent border border-dashed border-[var(--line)] rounded-[8px] px-2 py-0.5 text-[11px] outline-none"
                  />
                </>
              )}
            </div>

            {selNote.daily && dailySummary && (
              <div className="mt-3 rounded-[12px] border border-[var(--line)] bg-[var(--panel2)] p-2.5 text-xs">
                <button type="button" onClick={() => setShowDailySummary((v) => !v)} className="w-full flex items-center justify-between font-semibold cursor-pointer">
                  <span>Today's Tasks & Focus · {dailySummary.doneCount}/{dailySummary.totalCount} · {fmtDur(dailySummary.focusMin)}</span>
                  <ChevronDown size={14} className={cn("transition-transform", showDailySummary && "rotate-180")} />
                </button>
                {showDailySummary && dailySummary.tasks.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1 max-h-[120px] overflow-y-auto">
                    {dailySummary.tasks.map((t) => (
                      <div key={t.id} className="text-[11.5px] truncate">{t.done ? "✓" : "○"} {t.title}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(preview === "write" || preview === "split") && selectionRange && (
              <div className="mt-2 flex items-center gap-2 rounded-[10px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs">
                <Sparkles size={13} className="text-[var(--accent)]" />
                <span className="truncate flex-1">“{selectionRange.text.trim().slice(0, 48)}”</span>
                <ActionButton size="sm" variant="primary" onClick={createTaskFromSelection}>Selection → Task</ActionButton>
              </div>
            )}

            <div className={cn("flex-1 min-h-[300px] mt-4 relative", preview === "split" ? "grid grid-cols-1 lg:grid-cols-2 gap-4" : "flex flex-col")}>
              {(preview === "write" || preview === "split") && (
                <div className="relative flex flex-col flex-1 min-h-[300px]">
                  <textarea
                    ref={taRef}
                    value={draft.text}
                    onSelect={() => {
                      const ta = taRef.current;
                      if (!ta) return;
                      const txt = draft.text.slice(ta.selectionStart ?? 0, ta.selectionEnd ?? 0);
                      setSelectionRange((ta.selectionEnd ?? 0) > (ta.selectionStart ?? 0) && txt.trim() ? { start: ta.selectionStart ?? 0, end: ta.selectionEnd ?? 0, text: txt } : null);
                    }}
                    onKeyDown={(e) => {
                      if (slashState.active && filteredSlash.length > 0) {
                        if (e.key === "ArrowDown") { e.preventDefault(); setSlashState((s) => ({ ...s, selectedIdx: (s.selectedIdx + 1) % filteredSlash.length })); return; }
                        if (e.key === "ArrowUp") { e.preventDefault(); setSlashState((s) => ({ ...s, selectedIdx: (s.selectedIdx - 1 + filteredSlash.length) % filteredSlash.length })); return; }
                        if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); applySlash(filteredSlash[slashState.selectedIdx] ?? filteredSlash[0]); return; }
                        if (e.key === "Escape") { e.preventDefault(); setSlashState({ active: false, triggerIdx: -1, filter: "", selectedIdx: 0 }); return; }
                      }
                      if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); flushSave(); toast("Note encrypted & saved", "ok"); }
                      if ((e.ctrlKey || e.metaKey) && e.key === "b") { e.preventDefault(); wrap("**", "**"); }
                      if ((e.ctrlKey || e.metaKey) && e.key === "i") { e.preventDefault(); wrap("*", "*"); }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((d) => ({ ...d, text: val }));
                      dirty.current = true;
                      const before = val.slice(0, e.target.selectionStart ?? val.length);
                      const m = before.match(/(?:^|[\s\n])\/([a-zA-Z0-9]*)$/);
                      setSlashState(m ? { active: true, triggerIdx: before.lastIndexOf("/"), filter: m[1] ?? "", selectedIdx: 0 } : { active: false, triggerIdx: -1, filter: "", selectedIdx: 0 });
                    }}
                    placeholder="Write freely · type / for commands or [[ for wiki links…"
                    className="note-page flex-1 min-h-[300px] w-full resize-none border-0 bg-transparent text-[15px] leading-[1.75] text-[var(--text)] placeholder:text-[var(--mut)]/35 focus:outline-none pb-16"
                  />

                  {slashState.active && filteredSlash.length > 0 && (
                    <Surface padding="sm" className="absolute left-0 top-8 z-30 w-60 flex flex-col gap-0.5">
                      {filteredSlash.map((cmd, i) => {
                        const Icon = cmd.icon;
                        return (
                          <button
                            key={cmd.id}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); applySlash(cmd); }}
                            className={cn("flex items-center justify-between rounded-[8px] px-2.5 py-1.5 text-xs cursor-pointer", i === slashState.selectedIdx ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold" : "hover:bg-[var(--panel2)]")}
                          >
                            <span className="flex items-center gap-2"><Icon size={13} />{cmd.label}</span>
                            <span className="font-mono text-[10px] text-[var(--mut)]">{cmd.hint}</span>
                          </button>
                        );
                      })}
                    </Surface>
                  )}

                  <MentionAutocomplete textareaRef={taRef} value={draft.text} onChange={(v) => { setDraft((d) => ({ ...d, text: v })); dirty.current = true; }} tasks={state.tasks} projects={state.projects} notes={state.notes} />
                </div>
              )}

              {(preview === "preview" || preview === "split") && (
                <div
                  data-note-preview="true"
                  className="note-page flex-1 min-h-[300px] rounded-[14px] border border-[var(--line)] bg-[var(--panel2)] p-4 sm:p-5 overflow-y-auto"
                  onClick={(e) => {
                    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-wiki-type]");
                    if (!chip) return;
                    const wt = chip.getAttribute("data-wiki-type");
                    const target = chip.getAttribute("data-wiki-target");
                    if (!target) return;
                    if (wt === "note") {
                      const match = state.notes.find((n) => n.title.toLowerCase() === target.toLowerCase() || n.day === target);
                      if (match) setSelId(match.id);
                    } else if (wt === "task") {
                      const task = state.tasks.find((t) => t.title.toLowerCase().includes(target.toLowerCase()));
                      openTaskDialog(task ? { taskId: task.id } : { initialTitle: target });
                    } else if (wt === "project") {
                      const proj = state.projects.find((p) => p.name.toLowerCase() === target.toLowerCase());
                      if (proj) { setPendingProjectFilterId(proj.id); setView("tasks"); }
                    }
                  }}
                >
                  {draft.text.trim() ? renderMarkdown(draft.text) : <span className="text-[var(--mut)]">Nothing to preview yet.</span>}
                </div>
              )}
            </div>

            {(linkedTasks.length > 0 || incomingNoteMentions.length > 0) && (
              <div className="mt-5 pt-3 border-t border-[var(--line)] flex flex-wrap gap-1.5">
                {linkedTasks.map((t) => (
                  <button key={t.id} type="button" onClick={() => openTaskDialog({ taskId: t.id })} className="chip cursor-pointer"><CheckSquare size={11} /> {t.title}</button>
                ))}
                {incomingNoteMentions.map((n) => (
                  <button key={n.id} type="button" onClick={() => { loadedFor.current = null; setSelId(n.id); }} className="chip cursor-pointer text-[var(--accent)]"><FileText size={11} /> {n.title}</button>
                ))}
              </div>
            )}

            {(selNote.attachments?.length ?? 0) > 0 && (
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
                {selNote.attachments!.map((a) => (
                  <div key={a.id} className="group relative aspect-square rounded-[10px] overflow-hidden border border-[var(--line)]">
                    {a.kind === "image" ? (
                      <button type="button" onClick={() => setLightbox(a)} className="h-full w-full cursor-zoom-in"><img src={a.dataUrl} alt={a.name} className="h-full w-full object-cover" /></button>
                    ) : (
                      <button type="button" onClick={() => setLightbox(a)} className="h-full w-full flex flex-col items-center justify-center p-2 cursor-pointer">
                        {a.kind === "video" ? <Film size={18} /> : <Mic size={18} />}
                        <span className="text-[10px] truncate w-full mt-1">{a.name}</span>
                      </button>
                    )}
                    <button type="button" onClick={() => set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === selId ? { ...n, attachments: (n.attachments ?? []).filter((x) => x.id !== a.id) } : n)) }))} className="absolute right-1 top-1 hidden group-hover:block rounded bg-[var(--bg)] p-1 text-[var(--danger)] cursor-pointer"><Trash2 size={11} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {preview !== "preview" && (
          <div className="border-t border-[var(--line)] pt-2 flex items-center gap-1 overflow-x-auto scrollbar-none shrink-0">
            {[
              { t: "H1", i: <Heading1 size={13} />, f: () => prefix("# ") },
              { t: "H2", i: <Heading2 size={13} />, f: () => prefix("## ") },
              { t: "Bold", i: <Bold size={13} />, f: () => wrap("**", "**") },
              { t: "Italic", i: <Italic size={13} />, f: () => wrap("*", "*") },
              { t: "Underline", i: <Underline size={13} />, f: () => wrap("++", "++") },
              { t: "Strike", i: <Strikethrough size={13} />, f: () => wrap("~~", "~~") },
              { t: "Highlight", i: <Highlighter size={13} />, f: () => wrap("==", "==") },
              { t: "Quote", i: <Quote size={13} />, f: () => prefix("> ") },
              { t: "Bullets", i: <List size={13} />, f: () => prefix("- ") },
              { t: "Numbered", i: <ListOrdered size={13} />, f: () => prefix("1. ") },
              { t: "Checklist", i: <ListTodo size={13} />, f: () => prefix("- [ ] ") },
              { t: "Link", i: <Link2 size={13} />, f: () => wrap("[", "](https://)") },
            ].map((b) => (
              <button key={b.t} type="button" title={b.t} onClick={b.f} className="p-1.5 rounded-[8px] text-[var(--mut)] hover:text-[var(--accent)] hover:bg-[var(--panel2)] cursor-pointer">{b.i}</button>
            ))}
            <label className="chip cursor-pointer ml-1"><ImageIcon size={12} /> Photo<input type="file" accept="image/*" className="hidden" onChange={(e) => { onMediaFile(e.target.files?.[0], "image"); e.target.value = ""; }} /></label>
            <label className="chip cursor-pointer"><Film size={12} /> Video<input type="file" accept="video/*" className="hidden" onChange={(e) => { onMediaFile(e.target.files?.[0], "video"); e.target.value = ""; }} /></label>
            {recSec === null ? (
              <button type="button" onClick={startRecording} className="chip cursor-pointer"><Mic size={12} /> Record</button>
            ) : (
              <button type="button" onClick={() => stopRecording(true)} className="chip text-[var(--danger)] cursor-pointer"><Square size={10} /> {recSec}s</button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-[calc(100vh-140px)] sm:h-[calc(100vh-115px)] flex-col w-full max-w-full overflow-hidden">
      <SlideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Folders & Notes" subtitle={`${notes.length} encrypted notes`}>
        <div className="h-full flex flex-col">
          <NoteSidebarTree {...sidebarProps} />
        </div>
      </SlideDrawer>

      <div className="flex min-h-0 flex-1 w-full min-w-0 gap-3">
        {!zenMode && (
          <Surface
            padding="sm"
            className={cn(
              "hidden md:flex md:w-[250px] shrink-0 flex-col overflow-hidden",
              bentoTakeover && "lg:hidden"
            )}
          >
            <NoteSidebarTree {...sidebarProps} />
          </Surface>
        )}

        <Surface padding="md" className="flex flex-1 min-h-0 flex-col overflow-hidden">
          {renderEditor(false)}
        </Surface>

        {!zenMode && inspectorOpen && selNote && (
          <Surface
            padding="sm"
            className="hidden xl:flex w-[240px] shrink-0 flex-col gap-4 overflow-y-auto"
            data-testid="notes-inspector"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                Inspector
              </span>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="text-[11px] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                aria-label="Close inspector"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--mut)]">
                Outline ({headingOutline.length})
              </span>
              {headingOutline.length === 0 ? (
                <p className="text-[11.5px] text-[var(--mut)]/80">
                  Add <code className="font-mono"># Headings</code> to build a live table of contents.
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {headingOutline.map((h, i) => (
                    <button
                      key={`${h.line}-${i}`}
                      type="button"
                      onClick={() => scrollToHeading(h)}
                      className={cn(
                        "truncate rounded-[6px] px-2 py-1 text-left text-[12px] text-[var(--text)] hover:bg-[var(--panel2)] hover:text-[var(--accent)] cursor-pointer",
                        h.level === 2 && "pl-4 text-[11.5px] opacity-90",
                        h.level >= 3 && "pl-6 text-[11px] text-[var(--mut)]"
                      )}
                    >
                      {h.text}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-[var(--line)] pt-3">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--mut)]">
                Backlinks ({incomingNoteMentions.length})
              </span>
              {incomingNoteMentions.length === 0 ? (
                <p className="text-[11.5px] text-[var(--mut)]/80">
                  Link notes with <code className="font-mono">[[Title]]</code>.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {incomingNoteMentions.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => { loadedFor.current = null; setSelId(n.id); }}
                      className="flex items-center gap-1.5 truncate rounded-[6px] px-2 py-1 text-left text-[12px] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    >
                      <FileText size={11} className="shrink-0" />
                      <span className="truncate">{n.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-[var(--line)] pt-3">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--mut)]">
                Linked Tasks ({linkedTasks.length})
              </span>
              {linkedTasks.length === 0 ? (
                <p className="text-[11.5px] text-[var(--mut)]/80">Select text to convert into a linked task.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {linkedTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openTaskDialog({ taskId: t.id })}
                      className="flex items-center gap-1.5 truncate rounded-[6px] px-2 py-1 text-left text-[12px] text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer"
                    >
                      <CheckSquare size={11} className="shrink-0 text-[var(--ok)]" />
                      <span className="truncate">{t.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!selNote.id.startsWith("draft-daily-") && (
              <div className="mt-auto border-t border-[var(--line)] pt-3">
                <HoldToConfirmButton
                  durationMs={900}
                  label="Hold to delete note"
                  onConfirm={() => {
                    const now = Date.now();
                    set((s) => ({
                      ...s,
                      notes: s.notes.filter((x) => x.id !== selNote.id),
                      deleted: { ...s.deleted, notes: { ...(s.deleted?.notes ?? {}), [selNote.id]: now } },
                    }));
                    deleteFromDb("notes", selNote.id).catch(() => {});
                    setSelId(state.notes.find((x) => x.id !== selNote.id)?.id ?? null);
                    loadedFor.current = null;
                    toast("Note deleted", "warn");
                  }}
                  className="w-full"
                />
              </div>
            )}
          </Surface>
        )}
      </div>

      <Modal open={!!editingFolder} onClose={() => setEditingFolder(null)} title="Rename Folder" width={380} footer={
        <>
          <Btn variant="ghost" size="sm" onClick={() => setEditingFolder(null)}>Cancel</Btn>
          <Btn variant="primary" size="sm" onClick={() => {
            if (!editingFolder?.name.trim()) return;
            set((s) => ({ ...s, folders: s.folders.map((f) => (f.id === editingFolder.id ? { ...f, name: editingFolder.name.trim() } : f)) }));
            setEditingFolder(null);
          }}>Save</Btn>
        </>
      }>
        <TextInput autoFocus value={editingFolder?.name ?? ""} onChange={(e) => setEditingFolder((p) => (p ? { ...p, name: e.target.value } : null))} />
      </Modal>

      <Modal open={popped} onClose={() => setPopped(false)} title={selNote?.title ?? "Note"} width={1040}>
        <div className="h-[76vh] flex flex-col">{renderEditor(true)}</div>
      </Modal>

      <Modal open={!!lightbox} onClose={() => setLightbox(null)} title={lightbox?.name ?? ""} width={860}>
        {lightbox?.kind === "image" && <img src={lightbox.dataUrl} alt={lightbox.name} className="mx-auto max-h-[72vh] rounded-[12px]" />}
        {lightbox?.kind === "video" && <video src={lightbox.dataUrl} controls className="mx-auto max-h-[72vh] w-full rounded-[12px]" />}
        {lightbox?.kind === "audio" && <audio src={lightbox.dataUrl} controls className="w-full my-6" />}
      </Modal>

      <Modal open={showCheatsheet} onClose={() => setShowCheatsheet(false)} title="Markdown & Shortcuts" width={480}>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {[["Bold", "Ctrl+B · **text**"], ["Italic", "Ctrl+I · *text*"], ["Save", "Ctrl+S"], ["Commands", "Type /"], ["Wiki Link", "Type [["], ["Mention", "Type @"]].map(([k, v]) => (
            <div key={k} className="rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-2.5 flex justify-between">
              <span className="font-semibold">{k}</span>
              <span className="font-mono text-[var(--mut)]">{v}</span>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
