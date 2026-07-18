import { describe, expect, it, vi } from "vitest";
import { withRetry } from "../components/dashboard/api";

describe("upload retry", () => {
  it("recovers from temporary failures", async () => {
    const operation = vi.fn()
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockResolvedValue("done");

    await expect(withRetry(operation, { delaysMs: [0, 0] })).resolves.toBe("done");
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it("stops after the configured attempts", async () => {
    const operation = vi.fn().mockRejectedValue(new Error("still unavailable"));

    await expect(withRetry(operation, { attempts: 2, delaysMs: [0] })).rejects.toThrow("still unavailable");
    expect(operation).toHaveBeenCalledTimes(2);
  });
});
