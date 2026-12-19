import { useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { Folder as FolderType, Note } from "../../types";
import { fmtDayShort, isoDate } from "../../utils/core";
import { SearchInput, TextInput, cn } from "../ui";
import { ActionButton } from "../../ui/primitives";

const isoOf = (ts: number) => isoDate(new Date(ts));

export function NoteSidebarTree({
  notes,
  allNotes,
  folders,
  allNoteTags,
  selId,
  folderSel,
  setFolderSel,
  tagFilter,
  setTagFilter,
  query,
  setQuery,
  selFolderId,
  expandedFolders,
  toggleFolderExpand,
  draftTitle,
  today,
  onSelectNote,
  onCreateNote,
  onCreateNoteInFolder,
  onDeleteNote,
  onTogglePinNote,
  onAddFolder,
  onEditFolder,
  onDeleteFolder,
  onTogglePinFolder,
}: {
  notes: Note[];
  allNotes: Note[];
  folders: FolderType[];
  allNoteTags: string[];
  selId: string | null;
  folderSel: string;
  setFolderSel: (v: string) => void;
  tagFilter: string | null;
  setTagFilter: (fn: (cur: string | null) => string | null) => void;
  query: string;
  setQuery: (v: string) => void;
  selFolderId?: string;
  expandedFolders: Record<string, boolean>;
  toggleFolderExpand: (id: string) => void;
  draftTitle: string;
  today: string;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onCreateNoteInFolder: (folderId: string) => void;
  onDeleteNote: (n: Note) => void;
  onTogglePinNote: (n: Note) => void;
  onAddFolder: (name: string) => void;
  onEditFolder: (f: { id: string; name: string }) => void;
  onDeleteFolder: (id: string) => void;
  onTogglePinFolder: (id: string, pinned?: boolean) => void;
}) {
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolder, setNewFolder] = useState("");

  const submitFolder = () => {
    const v = newFolder.trim();
    if (!v) return;
    onAddFolder(v);
    setNewFolder("");
    setShowNewFolder(false);
  };

  const renderNoteItem = (n: Note) => {
    const active = selId === n.id;
    return (
      <div key={n.id} className="group/note relative flex items-center">
        <button
          type="button"
          onClick={() => onSelectNote(n.id)}
          className={cn(
            "min-w-0 flex-1 rounded-[8px] px-2.5 py-1.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 border",
            active
              ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold border-[var(--accent)]/35"
              : "text-[var(--text)] hover:bg-[var(--panel2)] border-transparent font-medium"
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {n.pinned ? (
              <Pin size={11} className="text-[var(--accent)] shrink-0" fill="currentColor" />
            ) : n.daily ? (
              <Calendar size={12} className={active ? "text-[var(--accent)] shrink-0" : "text-[var(--mut)] shrink-0"} />
            ) : (
              <FileText size={12} className={active ? "text-[var(--accent)] shrink-0" : "text-[var(--mut)] shrink-0"} />
            )}
            <span className="truncate text-[12.5px]">{n.title || "Untitled note"}</span>
            {(n.attachments?.length ?? 0) > 0 && <Paperclip size={10} className="text-[var(--mut)] shrink-0" />}
          </div>
          <span className="font-mono text-[10px] text-[var(--mut)] shrink-0 tabular-nums transition-opacity group-hover/note:opacity-0 group-focus-within/note:opacity-0">
            {fmtDayShort(isoOf(n.updatedAt))}
          </span>
        </button>

        <div className="pointer-events-none absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-r-[8px] bg-gradient-to-l from-[var(--surface-solid)] via-[var(--surface-solid)] to-transparent pl-5 pr-1 opacity-0 transition-opacity group-hover/note:pointer-events-auto group-hover/note:opacity-100 group-focus-within/note:pointer-events-auto group-focus-within/note:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePinNote(n);
            }}
            className="p-1 text-[var(--mut)] hover:text-[var(--accent)] cursor-pointer"
            title={n.pinned ? "Unpin note" : "Pin note"}
          >
            {n.pinned ? <PinOff size={11} /> : <Pin size={11} />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNote(n);
            }}
            className="p-1 text-[var(--mut)] hover:text-[var(--danger)] cursor-pointer"
            title="Delete note"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <SearchInput value={query} onChange={setQuery} placeholder="Search notes…" />

      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
          Folders & Notes
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNewFolder((v) => !v)}
            className="p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
            title="New folder"
          >
            <FolderPlus size={13} />
          </button>
          <button
            type="button"
            onClick={onCreateNote}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            <Plus size={13} /> Note
          </button>
        </div>
      </div>

      {showNewFolder && (
        <div className="flex items-center gap-1">
          <TextInput
            autoFocus
            value={newFolder}
            onChange={(e) => setNewFolder(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitFolder();
              if (e.key === "Escape") {
                setShowNewFolder(false);
                setNewFolder("");
              }
            }}
            placeholder="Folder name…"
            className="text-xs !py-1"
          />
          <ActionButton size="sm" variant="primary" onClick={submitFolder}>
            Add
          </ActionButton>
          <button
            type="button"
            onClick={() => setShowNewFolder(false)}
            className="p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-0.5 space-y-1">
        {allNoteTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pb-1.5">
            {allNoteTags.map((tg) => (
              <button
                key={tg}
                type="button"
                onClick={() => setTagFilter((cur) => (cur === tg ? null : tg))}
                className={cn(
                  "chip !py-0 !px-2 text-[10px] font-semibold cursor-pointer",
                  tagFilter === tg && "!border-[var(--accent)] !bg-[var(--accent-soft)] !text-[var(--accent)]"
                )}
              >
                #{tg}
              </button>
            ))}
          </div>
        )}

        {query.trim() || tagFilter ? (
          notes.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--mut)]">
              No matching notes.
            </div>
          ) : (
            notes.map(renderNoteItem)
          )
        ) : (
          <>
            <button
              type="button"
              onClick={() => setFolderSel("all")}
              className={cn(
                "w-full flex items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-left text-[12.5px] font-semibold transition-colors cursor-pointer hover:bg-[var(--panel2)]",
                folderSel === "all" ? "bg-[var(--panel2)] text-[var(--accent)]" : "text-[var(--text)]"
              )}
            >
              <FileText size={13} className="shrink-0 text-[var(--mut)]" />
              <span className="truncate flex-1">All notes</span>
              <span className="font-mono text-[10.5px] text-[var(--mut)] tabular-nums">
                {allNotes.length + (selId?.startsWith("draft-daily-") && folders.some((f) => f.id === "f-daily") ? 1 : 0)}
              </span>
            </button>

            {folders.map((f) => {
              const isExpanded = !!expandedFolders[f.id];
              const folderNotes = allNotes
                .filter((n) => n.folderId === f.id)
                .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);

              const displayed =
                f.id === "f-daily" && selId?.startsWith("draft-daily-")
                  ? [
                      {
                        id: selId,
                        title: draftTitle || "Today",
                        folderId: "f-daily",
                        createdAt: Date.now(),
                        updatedAt: Date.now(),
                        blob: { plain: "" },
                        daily: true,
                        day: selId.replace("draft-daily-", "") || today,
                      } as Note,
                      ...folderNotes,
                    ]
                  : folderNotes;

              return (
                <div key={f.id} className="flex flex-col group/folder select-none">
                  <div
                    onClick={() => {
                      setFolderSel(f.id);
                      toggleFolderExpand(f.id);
                    }}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-left text-[12.5px] font-semibold transition-colors cursor-pointer hover:bg-[var(--panel2)]",
                      selFolderId === f.id ? "text-[var(--accent)]" : "text-[var(--text)]"
                    )}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFolderExpand(f.id);
                      }}
                      className="p-0.5 text-[var(--mut)]"
                      aria-label={`Toggle folder ${f.name}`}
                    >
                      {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                    {f.id === "f-daily" ? (
                      <Calendar size={13} className="shrink-0 text-[var(--accent)]" />
                    ) : isExpanded ? (
                      <FolderOpen size={13} className="shrink-0 text-[var(--mut)]" />
                    ) : (
                      <Folder size={13} className="shrink-0 text-[var(--mut)]" />
                    )}
                    <span className="truncate flex-1">{f.name}</span>
                    <span className="font-mono text-[10.5px] text-[var(--mut)] tabular-nums">{displayed.length}</span>

                    <div className="hidden group-hover/folder:flex items-center gap-0.5 ml-1">
                      {f.id !== "f-daily" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCreateNoteInFolder(f.id);
                          }}
                          className="p-1 text-[var(--mut)] hover:text-[var(--accent)] cursor-pointer"
                          title="New note in folder"
                        >
                          <Plus size={11} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePinFolder(f.id, f.pinned);
                        }}
                        className="p-1 text-[var(--mut)] hover:text-[var(--accent)] cursor-pointer"
                        title={f.pinned ? "Unpin folder" : "Pin folder"}
                      >
                        {f.pinned ? <PinOff size={11} /> : <Pin size={11} />}
                      </button>
                      {f.id !== "f-daily" && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditFolder({ id: f.id, name: f.name });
                            }}
                            className="p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                            title="Rename folder"
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteFolder(f.id);
                            }}
                            className="p-1 text-[var(--mut)] hover:text-[var(--danger)] cursor-pointer"
                            title="Delete folder"
                          >
                            <Trash2 size={11} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pl-3.5 ml-2 flex flex-col gap-0.5 mt-0.5 mb-1">
                      {displayed.length === 0 ? (
                        <div className="py-1 px-2 text-[11px] text-[var(--mut)] italic">No notes</div>
                      ) : (
                        displayed.map(renderNoteItem)
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
