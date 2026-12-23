import { describe, it, expect } from 'vitest';
import {
  ESSENTIALS_PRESET,
  FEATURE_FLAG_CATALOG,
  PRO_PRESET,
  getPresetFlags,
  isFeatureEnabled,
} from '../featureFlags';
import { createEntityId } from '../../utils/ids';
import { getIsoWeekKey, toLocalDateKey, toMonthKey } from '../../utils/dateKeys';

describe('featureFlags', () => {
  it('defines all 46 flags in PRO_PRESET, ESSENTIALS_PRESET, and catalog', () => {
    expect(Object.keys(PRO_PRESET)).toHaveLength(46);
    expect(Object.keys(ESSENTIALS_PRESET)).toHaveLength(46);
    expect(FEATURE_FLAG_CATALOG).toHaveLength(46);
  });

  it('matches Essentials vs Pro preset defaults', () => {
    const essentials = getPresetFlags('essentials');
    const pro = getPresetFlags('pro');
    expect(essentials['module.tasks']).toBe(true);
    expect(essentials['module.habits']).toBe(false);
    expect(pro['module.habits']).toBe(true);
    expect(pro['tasks.microStepsLevel2']).toBe(true);
    expect(essentials['tasks.microStepsLevel2']).toBe(false);
    expect(isFeatureEnabled(essentials, 'tasks.autoCompleteParentPrompt')).toBe(true);
    expect(isFeatureEnabled({}, 'ui.privacyBlurButton')).toBe(true);
    expect(isFeatureEnabled({}, 'module.reports')).toBe(false);
  });
});

describe('ids & dateKeys', () => {
  it('creates prefixed entity IDs', () => {
    expect(createEntityId('tsk')).toMatch(/^tsk_/);
    expect(createEntityId('foc')).toMatch(/^foc_/);
    expect(createEntityId('not')).toMatch(/^not_/);
  });

  it('formats local calendar date keys without UTC shift', () => {
    const lateNight = new Date(2026, 0, 5, 23, 55, 0);
    expect(toLocalDateKey(lateNight)).toBe('2026-01-05');
    expect(toMonthKey(lateNight)).toBe('2026-01');
    expect(getIsoWeekKey(lateNight, 1)).toMatch(/^2026-W\d{2}$/);
  });
});
