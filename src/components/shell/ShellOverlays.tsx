import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Quote, Search, Sparkles, Trash2 } from "lucide-react";
import { APP_VERSION, QUOTES, type UiEngine } from "../../types";
import { useApp } from "../../store";
import { fmtDateLong, greetingFor, sessionMinutes, todayIso } from "../../utils/core";
import {
  buildQuickHabitFromName,
  createPlainNoteShell,
  routeBrainDump,
} from "../../utils/brainDumpRouter";
import { encryptText } from "../../utils/crypto";
import { getActiveVaultKey } from "../../security/masterKey";
import { checkDailyUpdate } from "../../utils/updater";
import { checkDailyNotice, type DeveloperNotice } from "../../services/noticeService";
import { playHabitChime, playTimerToggleSound } from "../../utils/audio";
import { initHardwareBackButton, triggerHaptic } from "../../utils/native";
import { requestDailyNote } from "../../utils/nav";
import { runViewTransition } from "../../utils/viewTransition";
import { Btn, Modal, TextInput } from "../ui";
import { LiveAnnouncer } from "../LiveAnnouncer";
import { MobileBottomNav } from "../MobileBottomNav";
import { ActionButton, SlideDrawer } from "../../ui/primitives";
import {
  CommandPalette,
  DeveloperNoticeModal,
  MORE_SHEET_NAV,
  OnboardingTourModal,
  SupportCoffeeModal,
  SyncDialog,
  TaskDialog,
  UpdateModal,
  prefetchView,
} from "./viewLoaders";

function useLazyMount(open: boolean): boolean {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  return mounted || open;
}

export function ShellOverlays({
  greeting,
  closeGreeting,
  paletteOpen,
  setPaletteOpen,
  onToggleTheme,
}: {
  greeting: boolean;
  closeGreeting: () => void;
  paletteOpen: boolean;
  setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onToggleTheme: () => void;
}) {
  const {
    state,
    set,
    toast,
    view,
    setView,
    openTaskDialog,
    taskDialog,
    closeTaskDialog,
    confirmReq,
    resolveConfirm,
    syncDialogOpen,
    openSyncDialog,
    closeSyncDialog,
    requestFocus,
    setPendingProjectFilterId,
    setPendingNoteId,
  } = useApp();

  const [confirmText, setConfirmText] = useState("");
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [namePromptInput, setNamePromptInput] = useState(state.settings.profileName || "");
  const [autoUpdateData, setAutoUpdateData] = useState<any>(null);
  const [showAutoUpdateModal, setShowAutoUpdateModal] = useState(false);
  const [activeNotice, setActiveNotice] = useState<DeveloperNotice | null>(null);
  const [showNoticeModal, setShowNoticeModal] = useState(false);

  const taskDialogMounted = useLazyMount(taskDialog.open);
  const syncDialogMounted = useLazyMount(syncDialogOpen);
  const updateModalMounted = useLazyMount(showAutoUpdateModal);
  const noticeModalMounted = useLazyMount(showNoticeModal);
  const paletteMounted = useLazyMount(paletteOpen);
  const tourMounted = useLazyMount(tourOpen);
  const supportMounted = useLazyMount(supportModalOpen);

  // Opt-in Background Update & Notice Check (only runs when explicitly enabled)
  useEffect(() => {
    if (state.settings.autoCheckUpdates !== true) return;
    let alive = true;
    checkDailyUpdate(APP_VERSION, state.settings.skippedUpdateVersion).then((info) => {
      if (alive && info) {
        setAutoUpdateData(info);
        setShowAutoUpdateModal(true);
      }
    });
    checkDailyNotice(state.settings.autoCheckUpdates).then((notice) => {
      if (alive && notice) {
        setActiveNotice(notice);
        setShowNoticeModal(true);
      }
    });
    return () => {
      alive = false;
    };
  }, [state.settings.autoCheckUpdates, state.settings.skippedUpdateVersion]);

  const completedTasksCount = useMemo(() => state.tasks.filter((t) => t.done).length, [state.tasks]);
  const totalFocusMinutes = useMemo(
    () => state.sessions.reduce((acc, s) => acc + sessionMinutes(s), 0),
    [state.sessions]
  );

  useEffect(() => {
    if (!state.meta?.hasSeenWelcome) return;
    if (state.settings.muteSupportPrompt) return;
    const reachesMilestone = completedTasksCount >= 10 || totalFocusMinutes >= 300;
    if (!reachesMilestone) return;
    const lastShown = state.settings.lastSupportPromptShownAt || 0;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - lastShown < sevenDaysMs) return;

    const t = setTimeout(() => setSupportModalOpen(true), 2500);
    return () => clearTimeout(t);
  }, [
    state.meta?.hasSeenWelcome,
    state.settings.muteSupportPrompt,
    state.settings.lastSupportPromptShownAt,
    completedTasksCount,
    totalFocusMinutes,
  ]);

  const handleSnoozeSupport = () => {
    set((s) => ({
      ...s,
      settings: { ...s.settings, lastSupportPromptShownAt: Date.now() },
    }));
    setSupportModalOpen(false);
  };

  const handlePermanentOptOut = () => {
    set((s) => ({
      ...s,
      settings: { ...s.settings, muteSupportPrompt: true, lastSupportPromptShownAt: Date.now() },
    }));
    setSupportModalOpen(false);
    toast("No worries at all! LifeLog will always stay 100% free and sovereign for you.", "ok");
  };

  useEffect(() => {
    if (
      !greeting &&
      state.meta?.hasSeenWelcome &&
      state.meta?.hasCompletedNamePrompt &&
      !state.settings.onboardingTourSeen
    ) {
      const t = setTimeout(() => setTourOpen(true), 450);
      return () => clearTimeout(t);
    }
  }, [
    greeting,
    state.meta?.hasSeenWelcome,
    state.meta?.hasCompletedNamePrompt,
    state.settings.onboardingTourSeen,
  ]);

  const showNamePrompt = Boolean(
    state.meta && state.meta.hasSeenWelcome && !state.meta.hasCompletedNamePrompt
  );

  const submitNamePrompt = (skip = false) => {
    const trimmed = skip ? "" : namePromptInput.trim();
    set((s) => ({
      ...s,
      settings: trimmed ? { ...s.settings, profileName: trimmed } : s.settings,
      meta: { ...s.meta, hasCompletedNamePrompt: true },
    }));
    triggerHaptic("success");
    if (!skip && trimmed) {
      toast(`Welcome to LifeLog, ${trimmed}!`, "ok");
    }
  };

  const handleQuickCapture = useCallback(
    async (raw: string) => {
      const today = todayIso();
      const routed = routeBrainDump(raw, {
        projects: state.projects,
        today,
        defaultDurationMin: state.settings.pomodoroMin || 25,
      });
      if (!routed) return;

      if (routed.kind === "task" && routed.task) {
        const task = routed.task;
        set((s) => ({ ...s, tasks: [task, ...s.tasks] }));
        toast(`Captured "${task.title}"`, "ok");
        return;
      }

      if (routed.kind === "habit" && routed.habitName) {
        const existing = state.habits.find(
          (h) => !h.archived && h.name.toLowerCase() === routed.habitName!.toLowerCase()
        );
        if (existing) {
          const done = existing.completions.includes(today);
          if (!done) playHabitChime();
          else playTimerToggleSound(true);
          set((s) => ({
            ...s,
            habits: s.habits.map((h) =>
              h.id === existing.id
                ? {
                    ...h,
                    completions: done
                      ? h.completions.filter((d) => d !== today)
                      : [...h.completions, today],
                  }
                : h
            ),
          }));
          toast(done ? `Unchecked "${existing.name}"` : `Logged "${existing.name}" today`, done ? "warn" : "ok");
        } else {
          const created = buildQuickHabitFromName(routed.habitName, state.habits.length);
          playHabitChime();
          set((s) => ({ ...s, habits: [...s.habits, created] }));
          toast(`Created habit "${created.name}"`, "ok");
        }
        return;
      }

      if (routed.kind === "log" && routed.logText) {
        set((s) => {
          const prev = s.dayLogs[today] ?? { energy: null, moodEmoji: null, mood: "", updatedAt: null };
          const mood = prev.mood?.trim() ? `${prev.mood.trim()}\n${routed.logText}` : routed.logText!;
          return {
            ...s,
            dayLogs: {
              ...s.dayLogs,
              [today]: { ...prev, mood, updatedAt: Date.now() },
            },
          };
        });
        toast("Added to today's Day Log", "ok");
        return;
      }

      if (routed.kind === "note" && routed.noteTitle) {
        const folderId = state.folders.find((f) => f.id === "f-ideas" || f.name.toLowerCase() === "ideas")?.id ?? "f-ideas";
        const shell = createPlainNoteShell(routed.noteTitle, folderId);
        const key = await getActiveVaultKey();
        const blob = await encryptText(key, routed.noteBody || "");
        set((s) => ({
          ...s,
          folders: s.folders.some((f) => f.id === folderId)
            ? s.folders
            : [...s.folders, { id: folderId, name: "Ideas" }],
          notes: [{ ...shell, blob }, ...s.notes],
        }));
        setPendingNoteId(shell.id);
        setView("notes");
        toast(`Created note "${shell.title}"`, "ok");
      }
    },
    [state.projects, state.habits, state.folders, state.settings.pomodoroMin, set, toast, setPendingNoteId, setView]
  );

  // Android Native Hardware Back Button Handler
  useEffect(() => {
    return initHardwareBackButton(() => {
      if (confirmReq?.open) {
        resolveConfirm(false);
        return true;
      }
      if (taskDialog.open) {
        closeTaskDialog();
        return true;
      }
      if (syncDialogOpen) {
        closeSyncDialog();
        return true;
      }
      if (showNoticeModal) {
        setShowNoticeModal(false);
        return true;
      }
      if (paletteOpen) {
        setPaletteOpen(false);
        return true;
      }
      if (help) {
        setHelp(false);
        return true;
      }
      if (moreSheetOpen) {
        setMoreSheetOpen(false);
        return true;
      }
      if (greeting) {
        closeGreeting();
        return true;
      }
      if (view !== "dashboard") {
        setView("dashboard");
        return true;
      }
      return false;
    });
  }, [
    paletteOpen,
    moreSheetOpen,
    help,
    showNoticeModal,
    confirmReq?.open,
    taskDialog.open,
    closeTaskDialog,
    syncDialogOpen,
    closeSyncDialog,
    greeting,
    view,
    setView,
    closeGreeting,
    resolveConfirm,
    setPaletteOpen,
  ]);

  useEffect(() => setConfirmText(""), [confirmReq]);
  const blocked = !!confirmReq?.requireText && confirmText !== confirmReq.requireText;
  const hour = new Date().getHours();
  const name = state.settings.profileName.trim();

  /* Global keyboard shortcuts */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (confirmReq?.open) {
        if (e.key === "Enter" && !blocked) {
          e.preventDefault();
          resolveConfirm(true);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          resolveConfirm(false);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openTaskDialog();
        return;
      }
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.defaultPrevented) return;
      const sc = state.settings.shortcuts ?? {};
      const k = e.key === " " ? "space" : e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (view === "calendar" && (k === "d" || k === "w" || k === "m" || k === "t")) return;
      const action = Object.entries(sc).find(([, key]) => (key || "").toLowerCase() === k.toLowerCase())?.[0];
      if (!action) return;
      e.preventDefault();
      switch (action) {
        case "commandPalette":
          setPaletteOpen((prev) => !prev);
          break;
        case "newTask":
          openTaskDialog();
          break;
        case "newNote":
          setView("notes");
          window.location.hash = "notes";
          setTimeout(() => window.dispatchEvent(new CustomEvent("lifelog:new-note")), 60);
          break;
        case "openDashboard":
          setView("dashboard");
          break;
        case "openTasks":
          setView("tasks");
          break;
        case "openFocus":
          setView("focus");
          break;
        case "openCalendar":
          setView("calendar");
          break;
        case "openHabits":
          setView("habits");
          break;
        case "openNotes":
          setView("notes");
          break;
        case "openDayLog":
          setView("daylog");
          break;
        case "openReports":
          setView("reports");
          break;
        case "openReview":
          setView("review");
          break;
        case "openSettings":
          setView("settings");
          break;
        case "help":
          setHelp(true);
          break;
        case "togglePause": {
          const live = state.sessions.find((s) => s.status === "running");
          if (!live) {
            toast("No timer running", "warn");
            break;
          }
          const lp = live.pauses[live.pauses.length - 1];
          const isPaused = !!lp && lp.resumeAt === null;
          const ts = Date.now();
          set((st) => ({
            ...st,
            sessions: st.sessions.map((x) =>
              x.id === live.id
                ? isPaused
                  ? {
                      ...x,
                      updatedAt: ts,
                      pauses: x.pauses.map((p, i) =>
                        i === x.pauses.length - 1 ? { ...p, resumeAt: ts } : p
                      ),
                    }
                  : { ...x, updatedAt: ts, pauses: [...x.pauses, { at: ts, resumeAt: null }] }
                : x
            ),
          }));
          toast(isPaused ? "Timer resumed" : "Timer paused", "ok");
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [
    state.settings.shortcuts,
    state.sessions,
    openTaskDialog,
    setPaletteOpen,
    setView,
    view,
    toast,
    set,
    confirmReq,
    blocked,
    resolveConfirm,
  ]);

  const quote = useMemo(() => {
    const pool = [...QUOTES, ...state.settings.customQuotes.filter((q) => q.trim())];
    return pool[Math.floor(Math.random() * pool.length)] ?? QUOTES[0];
  }, [greeting, state.settings.customQuotes]);

  return (
    <>
      <Modal
        open={greeting && Boolean(state.meta?.hasSeenWelcome) && !showNamePrompt && !tourOpen}
        onClose={closeGreeting}
        title="LifeLog"
        width={520}
      >
        <div className="relative flex flex-col items-start gap-4">
          <div
            className="h-1 -mt-4 -mx-4 sm:-mx-5 w-[calc(100%+32px)] sm:w-[calc(100%+40px)] rounded-t-2xl shrink-0"
            style={{ background: "var(--accent)" }}
          />
          <div>
            <div className="font-display text-[27px] font-bold leading-tight tracking-tight">
              {greetingFor(hour)}
              {name ? `, ${name}` : ""}.
            </div>
            <div className="mt-1 text-[13px] font-semibold" style={{ color: "var(--mut)" }}>
              {fmtDateLong(new Date())}
            </div>
          </div>
          <div className="w-full rounded-[14px] border border-[var(--line)] p-4 bg-[var(--panel2)]">
            <div className="flex items-start gap-3">
              <Quote size={20} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
              <p className="font-display text-[15.5px] font-semibold leading-relaxed" style={{ color: "var(--text)" }}>
                {quote}
              </p>
            </div>
          </div>
          <div className="flex w-full items-center justify-between gap-2 pt-1">
            <Btn variant="ghost" onClick={closeGreeting}>
              Skip
            </Btn>
            <Btn variant="primary" onClick={closeGreeting} className="flex-1 sm:flex-initial sm:min-w-[170px]">
              Let’s log the day →
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal open={showNamePrompt} onClose={() => submitNamePrompt(true)} title="Welcome to LifeLog" width={460}>
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-[18px] font-bold">What should LifeLog call you?</h3>
            <p className="text-[13px] text-[var(--mut)]">
              This will personalise your daily greeting and check-in reflections. You can always change it later in
              Settings.
            </p>
          </div>
          <TextInput
            autoFocus
            value={namePromptInput}
            onChange={(e) => setNamePromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitNamePrompt(false);
              }
            }}
            placeholder="e.g. Krish Patel"
          />
          <div className="flex w-full justify-end gap-2 pt-2">
            <Btn variant="ghost" onClick={() => submitNamePrompt(true)}>
              Skip
            </Btn>
            <Btn variant="primary" onClick={() => submitNamePrompt(false)}>
              Continue
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!confirmReq?.open}
        onClose={() => resolveConfirm(false)}
        title={
          confirmReq?.danger ? (
            <span className="flex items-center gap-2" style={{ color: "var(--accent)" }}>
              <Trash2 size={16} />
              {confirmReq?.title ?? "Confirm"}
            </span>
          ) : (
            confirmReq?.title ?? ""
          )
        }
        width={confirmReq?.compact ? 360 : 440}
        compact={confirmReq?.compact}
        zIndex={95}
        footer={
          <>
            <Btn variant="ghost" onClick={() => resolveConfirm(false)} size={confirmReq?.compact ? "sm" : "md"}>
              {confirmReq?.cancelLabel ?? "Cancel"}
            </Btn>
            <Btn
              variant="primary"
              disabled={blocked}
              size={confirmReq?.compact ? "sm" : "md"}
              onClick={() => resolveConfirm(true)}
            >
              {confirmReq?.confirmLabel ?? "Confirm"}
            </Btn>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed" style={{ color: "var(--text)" }}>
          {confirmReq?.body}
        </p>
        {confirmReq?.requireText && (
          <div className="mt-3">
            <span className="lbl">Type “{confirmReq.requireText}” to confirm</span>
            <TextInput
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={confirmReq.requireText}
            />
          </div>
        )}
      </Modal>

      {taskDialogMounted && (
        <Suspense fallback={null}>
          <TaskDialog />
        </Suspense>
      )}
      {syncDialogMounted && (
        <Suspense fallback={null}>
          <SyncDialog open={syncDialogOpen} onClose={closeSyncDialog} />
        </Suspense>
      )}
      {updateModalMounted && (
        <Suspense fallback={null}>
          <UpdateModal
            open={showAutoUpdateModal}
            onClose={() => setShowAutoUpdateModal(false)}
            data={autoUpdateData}
          />
        </Suspense>
      )}
      {noticeModalMounted && (
        <Suspense fallback={null}>
          <DeveloperNoticeModal
            open={showNoticeModal}
            notice={activeNotice}
            onClose={() => setShowNoticeModal(false)}
          />
        </Suspense>
      )}
      <LiveAnnouncer />

      {paletteMounted && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            state={state}
            currentView={view}
            onNavigate={(v) => setView(v)}
            onNewTask={() => openTaskDialog()}
            onQuickCapture={handleQuickCapture}
            onSelectTask={(t) => openTaskDialog({ taskId: t.id })}
            onSelectSubtask={(task, subtask) => requestFocus(task.id, subtask.id)}
            onSelectNote={(note) => {
              setPendingNoteId(note.id);
              setView("notes");
            }}
            onToggleHabit={(habit) => {
              const today = todayIso();
              const done = habit.completions.includes(today);
              triggerHaptic("light");
              if (!done) playHabitChime();
              else playTimerToggleSound(true);
              set((s) => ({
                ...s,
                habits: s.habits.map((h) => {
                  if (h.id !== habit.id) return h;
                  const nextComp = done
                    ? h.completions.filter((d) => d !== today)
                    : [...h.completions, today];
                  const nextCounts = { ...(h.dailyCounts ?? {}) };
                  if (done) delete nextCounts[today];
                  else nextCounts[today] = h.targetCount ?? 1;
                  return { ...h, completions: nextComp, dailyCounts: nextCounts };
                }),
              }));
              toast(done ? `${habit.name} unmarked` : `${habit.name} kept today!`, done ? "warn" : "ok");
            }}
            onSelectProject={(project) => {
              setPendingProjectFilterId(project.id);
              setView("tasks");
            }}
            onOpenSync={openSyncDialog}
            onOpenDailyNote={() => {
              requestDailyNote(todayIso());
              setView("notes");
            }}
            onToggleTheme={onToggleTheme}
            onSelectEngine={(engine) => {
              runViewTransition(() => {
                set((s) => ({
                  ...s,
                  settings: { ...s.settings, uiEngine: engine },
                }));
              }, state.settings.reduceMotion);
              const ENGINE_LABELS: Record<UiEngine, string> = {
                bento: "Kinetic Bento",
                swiss: "Mono Swiss",
                glass: "Aura Spatial",
              };
              toast(`Switched UI to ${ENGINE_LABELS[engine]}`, "ok");
            }}
          />
        </Suspense>
      )}

      <Modal open={help} onClose={() => setHelp(false)} title="Keyboard Shortcuts Cheat Sheet" width={480}>
        <div className="flex flex-col gap-3.5 select-none">
          <div
            className="flex items-center justify-between rounded-xl p-3.5 border bg-[var(--panel2)]"
            style={{ borderColor: "color-mix(in srgb, var(--accent) 35%, var(--line))" }}
          >
            <div className="flex items-center gap-2.5">
              <Search size={16} style={{ color: "var(--accent)" }} />
              <div>
                <div className="text-[13px] font-bold">Universal Command Palette</div>
                <div className="text-[10.5px]" style={{ color: "var(--mut)" }}>
                  Search tasks, quick-capture, switch views instantly
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <kbd className="rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold bg-[var(--bg)] border-[var(--line)]">
                Ctrl
              </kbd>
              <span className="text-[11px] font-bold opacity-60">+</span>
              <kbd className="rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]">
                K
              </kbd>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="px-1 text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--mut)" }}>
              Navigation
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { action: "openDashboard", label: "Dashboard" },
                { action: "openTasks", label: "Tasks" },
                { action: "openFocus", label: "Focus & Timer" },
                { action: "openCalendar", label: "Calendar" },
                { action: "openHabits", label: "Habits" },
                { action: "openNotes", label: "Notes" },
                { action: "openDayLog", label: "Day Log" },
                { action: "openReports", label: "Reports" },
                { action: "openReview", label: "Review" },
                { action: "openSettings", label: "Settings" },
              ].map((item) => {
                const keyVal = state.settings.shortcuts[item.action] ?? "";
                return (
                  <div
                    key={item.action}
                    className="flex items-center justify-between rounded-xl border px-2.5 py-1.5 bg-[var(--panel2)]"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="text-[12px] font-bold truncate pr-1">{item.label}</span>
                    <kbd className="rounded-md border px-1.5 py-0.2 font-mono text-[10.5px] font-bold shrink-0 bg-[var(--bg)] border-[var(--line)]">
                      {keyVal ? keyVal.toUpperCase() : "—"}
                    </kbd>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="px-1 text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--mut)" }}>
              Actions & Creation
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { action: "newTask", label: "New task / Log entry" },
                { action: "newNote", label: "New note" },
                { action: "togglePause", label: "Pause / Resume timer" },
                { action: "help", label: "Shortcut cheat sheet" },
              ].map((item) => {
                const keyVal = state.settings.shortcuts[item.action] ?? "";
                return (
                  <div
                    key={item.action}
                    className="flex items-center justify-between rounded-xl border px-2.5 py-1.5 bg-[var(--panel2)]"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="text-[12px] font-bold truncate pr-1">{item.label}</span>
                    <kbd className="rounded-md border px-1.5 py-0.2 font-mono text-[10.5px] font-bold shrink-0 bg-[var(--bg)] border-[var(--line)]">
                      {keyVal === "space" ? "␣ space" : keyVal ? keyVal.toUpperCase() : "—"}
                    </kbd>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-2 pt-3 border-t border-[var(--line)] flex items-center justify-between">
            <span className="text-[11.5px] text-[var(--mut)]">Explore workspaces, privacy vault & shortcuts</span>
            <Btn
              variant="soft"
              size="sm"
              onClick={() => {
                setHelp(false);
                setTourOpen(true);
              }}
              className="gap-1.5 text-xs text-[var(--accent)] font-semibold"
            >
              <Sparkles size={13} /> Interactive Tour
            </Btn>
          </div>
        </div>
      </Modal>

      {tourMounted && (
        <Suspense fallback={null}>
          <OnboardingTourModal open={tourOpen} onClose={() => setTourOpen(false)} />
        </Suspense>
      )}

      {supportMounted && (
        <Suspense fallback={null}>
          <SupportCoffeeModal
            open={supportModalOpen}
            onClose={handleSnoozeSupport}
            completedTasksCount={completedTasksCount}
            totalFocusMinutes={totalFocusMinutes}
            onSnoozeWeek={handleSnoozeSupport}
            onPermanentOptOut={handlePermanentOptOut}
          />
        </Suspense>
      )}

      <MobileBottomNav
        currentView={view}
        onSelectView={(v) => {
          setView(v);
          window.location.hash = v;
        }}
        onOpenMore={() => setMoreSheetOpen((o) => !o)}
        moreOpen={moreSheetOpen}
      />

      <SlideDrawer
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        title="LifeLog Hub"
        subtitle="More workspaces & tools"
      >
        <div className="grid grid-cols-1 gap-2">
          {MORE_SHEET_NAV.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setView(item.id);
                  window.location.hash = item.id;
                  setMoreSheetOpen(false);
                }}
                onMouseEnter={() => prefetchView(item.id)}
                className={
                  active
                    ? "flex items-center gap-3 rounded-[12px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-3 text-left cursor-pointer"
                    : "flex items-center gap-3 rounded-[12px] border border-[var(--line)] bg-[var(--panel2)] px-3.5 py-3 text-left hover:border-[var(--accent)] cursor-pointer"
                }
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel)] text-[var(--accent)] shrink-0">
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold text-[var(--text)]">
                    {item.label}
                  </span>
                  <span className="block text-[11.5px] text-[var(--mut)] truncate">
                    {item.desc}
                  </span>
                </span>
              </button>
            );
          })}
          <div className="mt-2 grid grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]">
            <ActionButton
              variant="secondary"
              onClick={() => {
                onToggleTheme();
                setMoreSheetOpen(false);
              }}
            >
              Switch Theme
            </ActionButton>
            <ActionButton
              variant="primary"
              onClick={() => {
                setMoreSheetOpen(false);
                openTaskDialog();
              }}
            >
              New Task
            </ActionButton>
          </div>
        </div>
      </SlideDrawer>
    </>
  );
}
