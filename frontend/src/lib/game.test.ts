import { describe, expect, it } from "vitest";
import {
  OFFICIAL_DISCLAIMER,
  analyzeAxisPreview,
  analyzeClueOptions,
  computeDeterministicScore,
  evaluateRouteSelection,
  previewHarbor,
  INITIAL_VOYAGE,
  SONAR_CHARGES,
  VOYAGE_LEGS,
  applyLegResult,
  bankVoyage,
  consumePing,
  type VoyageState,
} from "./game";

describe("Fog Mailboat Frontend Domain Logic", () => {
  it("preserves the exact verbatim official disclaimer", () => {
    expect(OFFICIAL_DISCLAIMER).toBe(
      "This project is not audited, endorsed or operated by Zama. Use at your own risk."
    );
  });

  it("matches FogMailboat.sol canonical round 0 and non-repeating rotations", () => {
    const addr = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
    expect(previewHarbor(addr, 0)).toEqual([5, 1, 1, 2]);

    const r1 = previewHarbor(addr, 1);
    const r2 = previewHarbor(addr, 2);
    expect(r1).not.toEqual([5, 1, 1, 2]);
    expect(r2).not.toEqual(r1);
    expect(Math.max(...r1)).toBeGreaterThanOrEqual(5);
  });

  it("computes the canonical proposal dilemma on [5, 1, 1, 2] when fog is in North", () => {
    const chart: [number, number, number, number] = [5, 1, 1, 2];
    const summary = analyzeClueOptions(chart, 0, true); // NorthSouth, clue=true => Fog in North

    expect(summary.safePair).toEqual([2, 3]); // SW + SE
    expect(summary.safeScore).toBe(3); // 1 + 2 = 3 guaranteed
    expect(summary.bestGamblePair).toEqual([0, 3]); // NW + SE
    expect(summary.bestGambleReward).toBe(7); // 5 + 2 = 7 or 0
    expect(summary.bestGambleEv).toBe(3.5); // EV 3.5 > 3.0!
  });

  it("classifies Safe, Gamble, and Reckless routes accurately", () => {
    const chart: [number, number, number, number] = [5, 1, 1, 2];

    const safe = evaluateRouteSelection(chart, 0, true, 2, 3);
    expect(safe.kind).toBe("SAFE");
    expect(safe.successProbability).toBe(1);
    expect(safe.expectedValue).toBe(3);

    const gamble = evaluateRouteSelection(chart, 0, true, 0, 3);
    expect(gamble.kind).toBe("GAMBLE");
    expect(gamble.successProbability).toBe(0.5);
    expect(gamble.expectedValue).toBe(3.5);

    const reckless = evaluateRouteSelection(chart, 0, true, 0, 1);
    expect(reckless.kind).toBe("RECKLESS");
    expect(reckless.successProbability).toBe(0);
    expect(reckless.expectedValue).toBe(0);
  });

  it("computes deterministic audit scores identical to Solidity computeScore", () => {
    const chart: [number, number, number, number] = [5, 1, 1, 2];
    expect(computeDeterministicScore(chart, 0, 3, 0)).toEqual({ score: 0, hitFog: true });
    expect(computeDeterministicScore(chart, 0, 3, 1)).toEqual({ score: 7, hitFog: false });
    expect(computeDeterministicScore(chart, 2, 3, 1)).toEqual({ score: 3, hitFog: false });
  });

  it("evaluates asymmetric axis EV cleanly", () => {
    const asymmetric: [number, number, number, number] = [6, 2, 1, 3];
    const ns = analyzeAxisPreview(asymmetric, 0);
    const ew = analyzeAxisPreview(asymmetric, 1);
    expect(ns.expectedOptimalEv).toBeGreaterThan(ew.expectedOptimalEv);
  });
});

describe("voyage push-your-luck layer (mirrors FogMailboat.sol)", () => {
  it("accumulates the hold, sinks it all on fog, and resets pings", () => {
    let v = INITIAL_VOYAGE;
    v = consumePing(v, 0);
    let ev = applyLegResult(v, 3, false);
    expect(ev.kind).toBe("continue");
    v = consumePing(ev.voyage, 1);
    ev = applyLegResult(v, 6, false);
    expect(ev.voyage.cargoAtSea).toBe(9);
    expect(ev.voyage.pingsUsed).toBe(2);
    ev = applyLegResult(ev.voyage, 0, true);
    expect(ev).toMatchObject({ kind: "sunk", lost: 9 });
    expect(ev.voyage).toMatchObject({ cargoAtSea: 0, pingsUsed: 0, legsSailed: 0, voyagesSunk: 1, cargoLost: 9 });
  });

  it("caps pings at SONAR_CHARGES but blind legs cost nothing", () => {
    let v = INITIAL_VOYAGE;
    for (let i = 0; i < SONAR_CHARGES; i++) v = consumePing(v, 0);
    expect(() => consumePing(v, 1)).toThrow(/No sonar charges/);
    expect(consumePing(v, 2)).toBe(v);
  });

  it("auto-banks after the final leg and on manual bank", () => {
    let v: VoyageState = { ...INITIAL_VOYAGE, legsSailed: VOYAGE_LEGS - 1, cargoAtSea: 12 };
    const ev = applyLegResult(v, 14, false);
    expect(ev).toMatchObject({ kind: "banked", banked: 26 });
    expect(ev.voyage).toMatchObject({ cargoAtSea: 0, legsSailed: 0, voyagesBanked: 1, bestVoyage: 26 });
    v = { ...INITIAL_VOYAGE, cargoAtSea: 5, legsSailed: 2 };
    expect(bankVoyage(v).banked).toBe(5);
  });

  it("pays blind legs double and treats any pair as a coin flip", () => {
    expect(computeDeterministicScore([5, 1, 1, 2], 0, 3, 1, true)).toEqual({ score: 14, hitFog: false });
    expect(computeDeterministicScore([5, 1, 1, 2], 0, 3, 0, true)).toEqual({ score: 0, hitFog: true });
    const blind = evaluateRouteSelection([5, 1, 1, 2], 2, null, 0, 3);
    expect(blind).toMatchObject({ kind: "BLIND", successProbability: 0.5, potentialScore: 14 });
  });
});
