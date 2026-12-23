import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { SvgBarLineChart } from '../SvgBarLineChart';
import { SvgDonutChart } from '../SvgDonutChart';
import { SvgProductivityHeatmap } from '../SvgProductivityHeatmap';
import { SvgEstimateComparisonChart } from '../SvgEstimateComparisonChart';

describe('Custom SVG chart guardrails', () => {
  it('renders all charts safely with zero data and uniform SVG aspect scaling', () => {
    const { container } = render(
      <div>
        <SvgBarLineChart data={[{ dateKey: '2026-04-10', focusMin: 0, pauseMin: 0, breakMin: 0, completedTasks: 0 }]} />
        <SvgDonutChart slices={[{ key: 'a', label: 'A', value: 0, colorHex: '#3B82F6' }]} />
        <SvgProductivityHeatmap matrix={Array.from({ length: 7 }, () => Array<number>(24).fill(0))} maxScore={0} />
        <SvgEstimateComparisonChart rows={[]} />
      </div>,
    );

    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThanOrEqual(2);
    for (const svg of svgs) {
      expect(svg.getAttribute('preserveAspectRatio')).not.toBe('none');
    }
  });
});
