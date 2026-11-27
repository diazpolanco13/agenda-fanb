import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => {
  const where = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn(() => ({ where }));
  const update = vi.fn(() => ({ set }));
  return { update, set, where };
});

vi.mock("../database", () => ({
  default: {
    update: mocks.update,
  },
  schema: {
    userTable: { id: "user.id" },
    sessionTable: { id: "session.id" },
  },
}));

import {
  ACTIVITY_THROTTLE_MS,
  recordUserSignInActivity,
  resetUserActivityThrottleCache,
  touchUserActivityThrottled,
} from "./touch-user-activity";

afterEach(() => {
  resetUserActivityThrottleCache();
  vi.clearAllMocks();
});

describe("touch-user-activity", () => {
  it("records sign-in activity immediately for user and session", async () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    await recordUserSignInActivity("user-1", "session-1", now);

    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.set).toHaveBeenNthCalledWith(1, { lastActiveAt: now });
    expect(mocks.set).toHaveBeenNthCalledWith(2, { updatedAt: now });
  });

  it("throttles repeated touches within 5 minutes", async () => {
    const t0 = new Date("2026-11-26T12:00:00.000Z");
    const t1 = new Date(t0.getTime() + 60_000);
    const t2 = new Date(t0.getTime() + ACTIVITY_THROTTLE_MS + 1);

    touchUserActivityThrottled("user-2", "sess-2", null, t0);
    await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledTimes(2);

    touchUserActivityThrottled("user-2", "sess-2", null, t1);
    await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledTimes(2);

    touchUserActivityThrottled("user-2", "sess-2", null, t2);
    await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledTimes(4);
  });

  it("skips DB write when sessionUpdatedAt is already within throttle window", async () => {
    const sessionUpdatedAt = new Date("2026-11-26T11:58:00.000Z");
    const now = new Date("2026-11-26T12:00:00.000Z");

    touchUserActivityThrottled("user-3", "sess-3", sessionUpdatedAt, now);
    await Promise.resolve();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
