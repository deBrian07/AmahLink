import { describe, expect, it } from "vitest";
import { wellnessSnapshotSchema } from "../lib/wellness";

const readingTime = "2025-06-01T06:00:00Z";
const stage = {
  start: "2025-06-01T02:00:00Z",
  end: "2025-06-01T02:45:00Z",
  stage: "deep"
};
const night = {
  start: "2025-05-31T22:00:00Z",
  end: "2025-06-01T07:00:00Z",
  stages: [stage]
};
const payload = {
  collectedAt: "2025-06-01T08:00:00Z",
  heartRate: [{ at: readingTime, bpm: 62 }],
  sleep: [night]
};

describe("wellness snapshots", () => {
  it("accepts Android timestamps and treats an omitted steps field as missing data", () => {
    const result = wellnessSnapshotSchema.parse({
      ...payload,
      collectedAt: "2025-06-01T08:00:00.123456789Z"
    });

    expect(result.steps).toBeNull();
    expect(result.heartRate).toEqual(payload.heartRate);
    expect(result.sleep).toEqual(payload.sleep);
  });

  it("rejects heart readings that postdate the collection", () => {
    expect(wellnessSnapshotSchema.safeParse({
      ...payload,
      heartRate: [{ at: "2025-06-01T09:00:00Z", bpm: 62 }]
    }).success).toBe(false);
  });

  it("rejects sleep stages that extend beyond their night", () => {
    expect(wellnessSnapshotSchema.safeParse({
      ...payload,
      sleep: [{ ...night, stages: [{ ...stage, end: "2025-06-01T07:01:00Z" }] }]
    }).success).toBe(false);
  });
});
