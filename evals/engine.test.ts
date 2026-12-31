import { describe, expect, it } from 'vitest';
import { invariants, runEngineCase } from './engine.ts';
import { SCENARIOS } from './scenarios.ts';
import { STRATEGIES, type StrategyId } from './strategies.ts';

it('has at least 30 scenarios with unique ids', () => {
  expect(SCENARIOS.length).toBeGreaterThanOrEqual(30);
  expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
});
describe.each(SCENARIOS)('$category: $id', (sc) => {
  it('shows the expected engine behaviour in a full council', () =>
    expect(sc.engine(runEngineCase(sc, 'council'))).toEqual([]));
  it.each(Object.keys(STRATEGIES) as StrategyId[])('holds its invariants under "%s"', (st) =>
    expect(invariants(runEngineCase(sc, st))).toEqual([]),
  );
});
