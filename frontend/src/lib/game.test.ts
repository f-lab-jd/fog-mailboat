import { describe, expect, it } from "vitest";
import {
  OFFICIAL_DISCLAIMER,
  analyzeAxisPreview,
  analyzeClueOptions,
  computeDeterministicScore,
  evaluateRouteSelection,
  previewHarbor,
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
