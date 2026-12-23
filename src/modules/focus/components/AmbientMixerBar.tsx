import { Volume2, VolumeX } from 'lucide-react';
import type { AmbientSoundType } from '../../../core/focus/ambientSynth';

const SOUNDS: { id: AmbientSoundType; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'brown_noise', label: 'Brown' },
  { id: 'pink_noise', label: 'Pink' },
  { id: 'soft_rain', label: 'Rain' },
  { id: 'tick', label: 'Tick' },
];

interface AmbientMixerBarProps {
  sound: AmbientSoundType;
  volume: number;
  onSelectSound: (sound: AmbientSoundType) => void;
  onChangeVolume: (volume: number) => void;
}

export function AmbientMixerBar({
  sound,
  volume,
  onSelectSound,
  onChangeVolume,
}: AmbientMixerBarProps) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
          {sound === 'off' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[var(--accent)]" />}
          <span>Ambient Audio (Offline Web Audio)</span>
        </span>
        <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
          {Math.round(volume * 100)}%
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SOUNDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSound(item.id)}
            className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-xs font-medium tactile-press ${
              sound === item.id
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {sound !== 'off' && (
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          aria-label="Ambient volume"
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          className="w-full accent-[var(--accent)]"
        />
      )}
    </div>
  );
}
