import { useEffect, useState } from "react";
import { Bell, CheckSquare, Clock, Quote, Sparkles, Volume2 } from "lucide-react";
import { DEFAULT_SHORTCUTS, QUOTES, REPORT_WIDGETS, SHORTCUT_ACTIONS } from "../../types";
import { useApp } from "../../store";
import {
  playHabitChime,
  playNotificationAlarmSound,
  playTaskToggleSound,
  playTimerFinishSound,
  playTimerStartSound,
  playTimerToggleSound,
} from "../../utils/audio";
import {
  checkNativeNotificationPermission,
  isNative,
  requestNativeNotificationPermission,
  testNotificationAlert,
  triggerHaptic,
} from "../../utils/native";
import { Btn, Labeled, Seg, TextArea, TextInput, Toggle } from "../../components/ui";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

export function ShortcutsTab({
  section,
  patch,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
}) {
  const { state, toast } = useApp();
  const s = state.settings;

  const [quotesDraft, setQuotesDraft] = useState(s.customQuotes.join("\n"));
  useEffect(() => setQuotesDraft(s.customQuotes.join("\n")), [s.customQuotes]);

  const [pomodoroDraft, setPomodoroDraft] = useState(String(s.pomodoroMin));
  const [breakDraft, setBreakDraft] = useState(String(s.breakMin));
  const [countdownDraft, setCountdownDraft] = useState(String(s.countdownMin));
  const [reminderDraft, setReminderDraft] = useState(String(s.reminderLeadMin));

  useEffect(() => { setPomodoroDraft(String(s.pomodoroMin)); }, [s.pomodoroMin]);
  useEffect(() => { setBreakDraft(String(s.breakMin)); }, [s.breakMin]);
  useEffect(() => { setCountdownDraft(String(s.countdownMin)); }, [s.countdownMin]);
  useEffect(() => { setReminderDraft(String(s.reminderLeadMin)); }, [s.reminderLeadMin]);

  const commitPomodoro = () => {
    const val = Math.max(1, Math.min(180, parseInt(pomodoroDraft || "25", 10)));
    patch({ pomodoroMin: val });
    setPomodoroDraft(String(val));
  };
  const commitBreak = () => {
    const val = Math.max(1, Math.min(60, parseInt(breakDraft || "5", 10)));
    patch({ breakMin: val });
    setBreakDraft(String(val));
  };
  const commitCountdown = () => {
    const val = Math.max(1, Math.min(480, parseInt(countdownDraft || "45", 10)));
    patch({ countdownMin: val });
    setCountdownDraft(String(val));
  };
  const commitReminder = () => {
    const val = Math.max(0, Math.min(180, parseInt(reminderDraft || "0", 10)));
    patch({ reminderLeadMin: val });
    setReminderDraft(String(val));
  };

  const [nativePerm, setNativePerm] = useState(false);
  useEffect(() => {
    checkNativeNotificationPermission().then(setNativePerm);
  }, []);

  const enableNotifs = async () => {
    const granted = await requestNativeNotificationPermission();
    setNativePerm(granted);
    if (granted) {
      patch({ notifyEnabled: true });
      toast(
        isNative
          ? "Android notifications enabled — exact alarms will fire in background & even if app is closed!"
          : "Notifications enabled — reminders will fire when due!",
        "ok"
      );
    } else {
      toast("Notification permission was denied or dismissed.", "warn");
    }
  };

  const [testingNotif, setTestingNotif] = useState(false);
  const handleTestAlert = async () => {
    setTestingNotif(true);
    triggerHaptic("medium");
    playNotificationAlarmSound();
    try {
      const ok = await testNotificationAlert();
      if (ok) toast("🔔 Test alarm alert fired & chime played!", "ok");
      else toast("Notification sent (enable system permissions if banner didn't appear)", "warn");
    } catch {
      toast("Notification alert sounded in-app", "ok");
    } finally {
      setTestingNotif(false);
    }
  };

  const saveQuotes = () => {
    const lines = quotesDraft.split("\n").map((q) => q.trim()).filter(Boolean);
    patch({ customQuotes: lines });
    toast(lines.length ? `${lines.length} personal line(s) saved — mixed into the greeting` : "Personal quotes cleared", "ok");
  };

  return (
    <>
      {section(
        "Timer Presets & Defaults",
        "Used by the Focus mode — pomodoro length, break length, countdown default.",
        (
          <div className="flex flex-wrap items-end gap-4">
            <Labeled label="Pomodoro (min)">
              <TextInput
                type="number"
                min={1}
                max={180}
                className="w-[92px]"
                value={pomodoroDraft}
                onChange={(e) => setPomodoroDraft(e.target.value)}
                onBlur={commitPomodoro}
                onKeyDown={(e) => { if (e.key === "Enter") commitPomodoro(); }}
              />
            </Labeled>
            <Labeled label="Break (min)">
              <TextInput
                type="number"
                min={1}
                max={60}
                className="w-[92px]"
                value={breakDraft}
                onChange={(e) => setBreakDraft(e.target.value)}
                onBlur={commitBreak}
                onKeyDown={(e) => { if (e.key === "Enter") commitBreak(); }}
              />
            </Labeled>
            <Labeled label="Countdown default (min)">
              <TextInput
                type="number"
                min={1}
                max={480}
                className="w-[92px]"
                value={countdownDraft}
                onChange={(e) => setCountdownDraft(e.target.value)}
                onBlur={commitCountdown}
                onKeyDown={(e) => { if (e.key === "Enter") commitCountdown(); }}
              />
            </Labeled>
          </div>
        )
      )}

      {section(
        "Audio Chimes & Sound Synthesis",
        "Zero external audio files — pure 100% offline Web Audio API synthesis.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Timer &amp; Alarm Chimes</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Plays synthesized audio chimes on timer starts, completions, and schedule alarms.
                </div>
              </div>
              <Toggle checked={s.soundEnabled ?? true} onChange={(v) => patch({ soundEnabled: v })} />
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Tactile &amp; Habit Audio Feedback</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Acoustic pops on task completion, subtle clicks on pause/resume, and crystal C-major arpeggio on habit check-offs.
                </div>
              </div>
              <Toggle checked={s.soundFeedback ?? true} onChange={(v) => patch({ soundFeedback: v })} />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Btn size="sm" variant="outline" onClick={() => { playTimerStartSound(); toast("Played start chime", "ok"); }} className="gap-1.5 text-[11.5px]">
                <Volume2 size={13} /> Start Chime
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => { playTimerFinishSound(); toast("Played finish chime", "ok"); }} className="gap-1.5 text-[11.5px]">
                <Volume2 size={13} /> Finish Chime
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => { playHabitChime(); toast("Played habit crystal arpeggio", "ok"); }} className="gap-1.5 text-[11.5px]">
                <Sparkles size={13} className="text-amber-400" /> Habit Chime
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => { playTaskToggleSound(true); toast("Played task done pop", "ok"); }} className="gap-1.5 text-[11.5px]">
                <CheckSquare size={13} className="text-emerald-400" /> Task Pop
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => { playTimerToggleSound(false); toast("Played timer toggle click", "ok"); }} className="gap-1.5 text-[11.5px]">
                <Clock size={13} /> Timer Click
              </Btn>
              <Btn size="sm" variant="outline" onClick={() => { playNotificationAlarmSound(); toast("Played notification alarm chime", "ok"); }} className="gap-1.5 text-[11.5px]">
                <Bell size={13} /> Alarm Chime
              </Btn>
            </div>
          </div>
        )
      )}

      {section(
        "Reminders & Exact Wakeup Alarms",
        "High-reliability alerts for scheduled tasks, calendar time blocks, and snoozed items.",
        (
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-end gap-3">
              <Labeled label="Remind me … minutes before">
                <TextInput
                  type="number"
                  min={0}
                  max={180}
                  className="w-[110px]"
                  value={reminderDraft}
                  onChange={(e) => setReminderDraft(e.target.value)}
                  onBlur={commitReminder}
                  onKeyDown={(e) => { if (e.key === "Enter") commitReminder(); }}
                />
              </Labeled>
              <span className="chip text-[10.5px]" style={{ color: nativePerm ? "var(--ok)" : "var(--mut)" }}>
                <Bell size={10} /> {isNative ? "Android AlarmManager" : "Browser notification permission"}:{" "}
                {nativePerm ? "Granted" : "Not enabled"}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div className="flex flex-col gap-1">
                <Toggle
                  checked={s.notifyEnabled}
                  onChange={(v) => {
                    if (v && !nativePerm) enableNotifs();
                    else patch({ notifyEnabled: v });
                  }}
                  label="Enable Notifications & Exact Alarms"
                />
                <span className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                  {isNative
                    ? "Uses Android AlarmManager exact wakeup alarms — fires even when screen is locked or app is closed."
                    : "Dispatches desktop notifications, Service Worker background push, and audible harmonic chimes."}
                </span>
              </div>
              {!s.notifyEnabled && (
                <Btn size="sm" variant="primary" onClick={enableNotifs}>
                  <Bell size={12} /> Enable
                </Btn>
              )}
            </div>

            <div className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Test Notification &amp; Alarm System</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Dispatches a test notification banner, triggers device vibration, and sounds the synthesized alarm chime.
                </div>
              </div>
              <Btn variant="primary" onClick={handleTestAlert} disabled={testingNotif} className="shrink-0 gap-1.5">
                <Bell size={13} /> Test Notification &amp; Alarm
              </Btn>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Keyboard Shortcuts & Remapping",
        "Quick single-key navigation across the app. Automatically pauses when typing in text fields.",
        (
          <div className="flex flex-col gap-3">
            <div className="sm:hidden text-xs text-[var(--mut)] bg-[var(--panel2)] p-3 rounded-xl border border-[var(--line)] flex items-center gap-2">
              <span>💡</span>
              <span>Single-key shortcuts (Ctrl+K, 1-9, Space, Ctrl+N) are tuned for desktop physical keyboards. On mobile, touch navigation &amp; bottom bar are used.</span>
            </div>

            <div className="hidden sm:flex items-center justify-between p-3 rounded-2xl glass-clear border" style={{ borderColor: "var(--line)" }}>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs font-bold bg-[var(--panel2)] px-2 py-0.5 rounded-lg border border-[var(--line)]">Ctrl + K</span>
                <span className="text-[12.5px] font-bold">Universal Command Palette</span>
              </div>
              <span className="text-[11px] font-medium text-[var(--mut)]">Always active</span>
            </div>

            <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHORTCUT_ACTIONS.map((sa) => {
                const currentKey = s.shortcuts?.[sa.action] ?? DEFAULT_SHORTCUTS[sa.action] ?? "";
                return (
                  <div
                    key={sa.action}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 bg-[var(--panel2)]"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="text-[12.5px] font-bold truncate pr-2">{sa.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="text"
                        maxLength={10}
                        value={currentKey === "space" ? "space" : currentKey.toUpperCase()}
                        onKeyDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const pressed = e.key === " " ? "space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
                          patch({
                            shortcuts: {
                              ...s.shortcuts,
                              [sa.action]: pressed,
                            },
                          });
                          toast(`Remapped ${sa.label} to "${pressed}"`, "ok");
                        }}
                        onChange={() => {}}
                        title="Click and press any key to remap"
                        className="w-16 text-center font-mono text-[12px] font-bold py-1 px-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--accent)] cursor-pointer focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center justify-between pt-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                Click on any shortcut box and tap a new key on your keyboard to assign.
              </span>
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => {
                  patch({ shortcuts: { ...DEFAULT_SHORTCUTS } });
                  toast("Reset all shortcuts to default", "ok");
                }}
              >
                Reset to defaults
              </Btn>
            </div>
          </div>
        ),
        true,
        undefined,
        false,
        "Desktop Only"
      )}

      {section(
        "Greeting & Motivation Quotes",
        "Shown at launch with a quote — built-ins mixed with your own lines.",
        (
          <div className="flex flex-col gap-3">
            <Seg
              options={[
                { value: "daily", label: "First launch of the day only" },
                { value: "every", label: "Every launch" },
              ]}
              value={s.greeting}
              onChange={(v) => patch({ greeting: v })}
            />
            <div className="flex items-start gap-2.5 rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <Quote size={16} className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
              <span className="text-[12.5px] font-semibold leading-relaxed" style={{ color: "var(--text)" }}>
                {QUOTES[Math.floor(Math.random() * QUOTES.length)]}
              </span>
            </div>
            <Labeled label="Your own lines (one per line)" hint="mixed randomly with built-ins">
              <TextArea
                className="min-h-[84px] resize-y"
                value={quotesDraft}
                onChange={(e) => setQuotesDraft(e.target.value)}
                placeholder={"Show up for the hard hour.\nSmall logs, big clarity."}
              />
            </Labeled>
            <Btn size="sm" variant="primary" className="self-start" onClick={saveQuotes}>
              Save quotes
            </Btn>
          </div>
        ),
        true
      )}

      {section(
        "Tasks & Habits Workflow",
        "Connect daily habits with your task queue and unified agenda.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Project Habits into Today Tasks</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Show today's active recurring habits in your Today task list so you can check them off directly without switching tabs.
                </div>
              </div>
              <Toggle checked={s.showHabitsInTasks !== false} onChange={(v) => patch({ showHabitsInTasks: v })} />
            </div>
          </div>
        )
      )}

      {section(
        "Report Widgets Visibility",
        "Choose what appears in Reports — the grid reflows automatically as you toggle.",
        (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {REPORT_WIDGETS.map((rw) => (
              <div
                key={rw.key}
                className="flex items-center justify-between rounded-xl border px-3 py-2"
                style={{ borderColor: "var(--line)", background: "var(--bg)" }}
              >
                <div>
                  <div className="text-[12.5px] font-bold">{rw.label}</div>
                  <div className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                    {rw.desc}
                  </div>
                </div>
                <Toggle
                  checked={!!s.reportWidgets[rw.key]}
                  onChange={(v) => patch({ reportWidgets: { ...s.reportWidgets, [rw.key]: v } })}
                />
              </div>
            ))}
          </div>
        ),
        true
      )}
    </>
  );
}
