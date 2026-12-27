import { describe, expect, it } from 'vitest';
import { scoreBalls } from './useLiveMatch.js';

describe('live scoreboard calculation', () => {
  it('counts runs and wickets while legal balls alone advance overs', () => {
    const scoreboard = scoreBalls([
      { cycle: 1, innings: 1, runs: 1, extraRuns: 0, legal: true, wicket: false },
      { cycle: 1, innings: 1, runs: 0, extraRuns: 1, legal: false, wicket: false },
      { cycle: 1, innings: 1, runs: 4, extraRuns: 0, legal: true, wicket: true },
      { cycle: 2, innings: 1, runs: 6, extraRuns: 0, legal: true, wicket: false },
    ], 1, 1);

    expect(scoreboard).toEqual({ innings: 1, runs: 6, wickets: 1, legalBalls: 2, overs: '0.2', runRate: 18 });
  });

  it('returns a zeroed scoreboard before the first delivery', () => {
    expect(scoreBalls([], 1, 1)).toEqual({
      innings: 1, runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: 0,
    });
  });
});
