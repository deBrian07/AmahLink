import { z } from "zod";

const dayMs = 24 * 60 * 60 * 1000;
const timestamp = z.iso.datetime({ offset: true });

export const wellnessSnapshotSchema = z.object({
  collectedAt: timestamp,
  heartRate: z.array(z.object({
    at: timestamp,
    bpm: z.number().int().min(1).max(300)
  })).max(4320),
  sleep: z.array(z.object({
    start: timestamp,
    end: timestamp,
    stages: z.array(z.object({
      start: timestamp,
      end: timestamp,
      stage: z.enum(["awake", "rem", "light", "deep", "asleep", "unknown"])
    })).max(1000)
  })).max(32),
  steps: z.number().int().nonnegative().max(1_000_000).nullable().default(null)
}).superRefine((snapshot, context) => {
  const collectedAt = Date.parse(snapshot.collectedAt);
  if (collectedAt > Date.now() + 5 * 60 * 1000) {
    context.addIssue({ code: "custom", path: ["collectedAt"], message: "Collection time is in the future" });
  }

  snapshot.heartRate.forEach(({ at }, index) => {
    const time = Date.parse(at);
    if (time < collectedAt - 7 * dayMs || time > collectedAt) {
      context.addIssue({ code: "custom", path: ["heartRate", index, "at"], message: "Reading is outside the collection window" });
    }
  });

  snapshot.sleep.forEach((sleep, index) => {
    const start = Date.parse(sleep.start);
    const end = Date.parse(sleep.end);
    if (end <= start || start < collectedAt - 30 * dayMs || end > collectedAt) {
      context.addIssue({ code: "custom", path: ["sleep", index], message: "Sleep interval is outside the collection window or empty" });
    }
    sleep.stages.forEach((stage, stageIndex) => {
      const stageStart = Date.parse(stage.start);
      const stageEnd = Date.parse(stage.end);
      if (stageEnd <= stageStart || stageStart < start || stageEnd > end) {
        context.addIssue({ code: "custom", path: ["sleep", index, "stages", stageIndex], message: "Sleep stage is outside the sleep interval or empty" });
      }
    });
  });
});
