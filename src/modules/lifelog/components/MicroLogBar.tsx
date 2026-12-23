import { useState, type FormEvent } from 'react';
import { MapPin, Moon, Plus, Smile, Sun, Zap } from 'lucide-react';
import { useLifeLogStore } from '../../../stores/useLifeLogStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useUiStore } from '../../../stores/useUiStore';

interface MicroLogBarProps {
  dateKey: string;
}

const CONTEXT_PRESETS = ['Home', 'Desk', 'Library', 'Office', 'Travel'];

export function MicroLogBar({ dateKey }: MicroLogBarProps) {
  const sleepOn = useFeatureFlag('lifelog.sleepTracker');
  const moodOn = useFeatureFlag('lifelog.moodEnergyTracker');
  const eventsOn = useFeatureFlag('lifelog.quickTimelineEvents');
  const contextOn = useFeatureFlag('lifelog.manualContextTags');

  const logSleepWake = useLifeLogStore((s) => s.logSleepWake);
  const logMoodEnergy = useLifeLogStore((s) => s.logMoodEnergy);
  const logQuickEvent = useLifeLogStore((s) => s.logQuickEvent);
  const logContextTag = useLifeLogStore((s) => s.logContextTag);
  const pushToast = useUiStore((s) => s.pushToast);

  const [sleepHours, setSleepHours] = useState(7.5);
  const [mood, setMood] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [eventText, setEventText] = useState('');
  const [customContext, setCustomContext] = useState('');

  if (!sleepOn && !moodOn && !eventsOn && !contextOn) {
    return null;
  }

  const handleLogSleepDuration = async () => {
    await logSleepWake({
      dateKey,
      sleepDurationMin: Math.round(sleepHours * 60),
      text: `Slept ${sleepHours}h`,
    });
    pushToast({ message: `Logged ${sleepHours}h sleep.`, tone: 'success' });
  };

  const handleMoodEnergyTap = async (nextMood: 1 | 2 | 3 | 4 | 5 | null, nextEnergy: 1 | 2 | 3 | 4 | 5 | null) => {
    setMood(nextMood);
    setEnergy(nextEnergy);
    await logMoodEnergy({ dateKey, moodScore: nextMood, energyScore: nextEnergy });
    pushToast({ message: 'Check-in logged.', tone: 'success' });
  };

  const handleEventSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventText.trim()) return;
    await logQuickEvent(eventText, dateKey);
    setEventText('');
    pushToast({ message: 'Moment added to timeline.', tone: 'success' });
  };

  const handleContextSubmit = async (label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    await logContextTag(trimmed, dateKey);
    setCustomContext('');
    pushToast({ message: `Tagged context: ${trimmed}.`, tone: 'info' });
  };

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
        Optional 1-Tap Micro-Logs (Zero GPS)
      </h2>

      {sleepOn && (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => void logSleepWake({ dateKey, wakeAt: Date.now(), text: 'Woke up' })}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium min-h-[36px] tactile-press"
            >
              <Sun className="w-3.5 h-3.5 text-[var(--status-warning)]" />
              <span>Woke Up</span>
            </button>
            <button
              type="button"
              onClick={() => void logSleepWake({ dateKey, sleepStartAt: Date.now(), text: 'Going to bed' })}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium min-h-[36px] tactile-press"
            >
              <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Going to Bed</span>
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input
              type="range"
              min={3}
              max={12}
              step={0.5}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              aria-label="Sleep duration hours"
              className="w-24 accent-[var(--accent)]"
            />
            <span className="tabular-nums font-medium w-9">{sleepHours}h</span>
            <button
              type="button"
              onClick={() => void handleLogSleepDuration()}
              className="rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold min-h-[34px]"
            >
              Log Sleep
            </button>
          </div>
        </div>
      )}

      {moodOn && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] w-16">
              <Smile className="w-3.5 h-3.5" /> Mood
            </span>
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => void handleMoodEnergyTap(n, energy)}
                className={`min-w-[36px] min-h-[36px] rounded-[var(--radius-input)] border text-xs font-semibold tabular-nums ${
                  mood === n
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] w-16">
              <Zap className="w-3.5 h-3.5" /> Energy
            </span>
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => void handleMoodEnergyTap(mood, n)}
                className={`min-w-[36px] min-h-[36px] rounded-[var(--radius-input)] border text-xs font-semibold tabular-nums ${
                  energy === n
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {eventsOn && (
        <form onSubmit={(e) => void handleEventSubmit(e)} className="flex gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <input
            type="text"
            value={eventText}
            onChange={(e) => setEventText(e.target.value)}
            placeholder="Log a quick moment (e.g. Coffee with Alex, Great workout)..."
            className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs min-h-[40px]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-2 text-xs font-semibold shrink-0 min-h-[40px] tactile-press"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
      )}

      {contextOn && (
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[var(--border-subtle)]">
          <MapPin className="w-3.5 h-3.5 text-[var(--ink-muted)] mr-0.5" />
          {CONTEXT_PRESETS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => void handleContextSubmit(label)}
              className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium hover:border-[var(--accent)] min-h-[34px]"
            >
              {label}
            </button>
          ))}
          <input
            type="text"
            value={customContext}
            onChange={(e) => setCustomContext(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleContextSubmit(customContext);
              }
            }}
            placeholder="Custom..."
            className="w-24 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-2.5 py-1 text-xs min-h-[34px]"
          />
        </div>
      )}
    </section>
  );
}
