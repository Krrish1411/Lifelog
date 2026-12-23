import { useState, type ReactNode } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface PrivacyBlurTextProps {
  children: ReactNode;
  className?: string;
  inline?: boolean;
  allowPeek?: boolean;
}

/**
 * Smoothly blurs sensitive text (reflections, note snippets, private figures)
 * when `settings.privacyBlurActive` is enabled. Optional hover/tap peek lets
 * the owner inspect a single item without dropping the global shield.
 */
export function PrivacyBlurText({
  children,
  className = '',
  inline = false,
  allowPeek = true,
}: PrivacyBlurTextProps) {
  const blurActive = useSettingsStore((s) => s.settings.privacyBlurActive);
  const [peeking, setPeeking] = useState(false);

  const isBlurred = blurActive && !peeking;
  const Tag = inline ? 'span' : 'div';

  return (
    <Tag
      onMouseEnter={allowPeek && blurActive ? () => setPeeking(true) : undefined}
      onMouseLeave={allowPeek && blurActive ? () => setPeeking(false) : undefined}
      onClick={allowPeek && blurActive ? () => setPeeking((v) => !v) : undefined}
      style={{
        filter: isBlurred ? 'blur(6px)' : 'blur(0px)',
        transition: 'filter 160ms ease',
      }}
      className={`${isBlurred ? 'select-none cursor-pointer' : ''} ${className}`}
      title={isBlurred && allowPeek ? 'Privacy Blur active — hover or tap to peek' : undefined}
    >
      {children}
    </Tag>
  );
}
