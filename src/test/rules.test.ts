import { describe, expect, it } from "vitest";
import {
  appleSignInAvailable,
  canStartNewFriend,
  detectCrisis,
  detectSensitive,
  isFriendLocked,
  needsRechatConfirm,
  guestLoginPromptDue,
  trialChoiceDue,
  trialRemaining,
} from "@/lib/rules";

const start = "2026-01-01T00:00:00.000Z";
const at = (s: number) => new Date(start).getTime() + s * 1000;

describe("friend slot limit", () => {
  it("allows at most 2 active friends", () => {
    expect(canStartNewFriend(0)).toBe(true);
    expect(canStartNewFriend(1)).toBe(true);
    expect(canStartNewFriend(2)).toBe(false);
  });
});

describe("5-minute trial", () => {
  it("counts down from 300 seconds", () => {
    expect(trialRemaining(start, at(0))).toBe(300);
    expect(trialRemaining(start, at(299))).toBe(1);
    expect(trialRemaining(start, at(400))).toBe(0);
  });
  it("asks for a choice at 5 minutes, only during a trial", () => {
    expect(trialChoiceDue("trial", start, at(299))).toBe(false);
    expect(trialChoiceDue("trial", start, at(300))).toBe(true);
    expect(trialChoiceDue("confirmed", start, at(900))).toBe(false);
  });
});

describe("10-minute guest sign-in prompt", () => {
  it("shows for guests at 600 seconds and never for signed-in users", () => {
    expect(guestLoginPromptDue(false, start, at(599))).toBe(false);
    expect(guestLoginPromptDue(false, start, at(600))).toBe(true);
    expect(guestLoginPromptDue(true, start, at(6000))).toBe(false);
  });
});

describe("crisis detection", () => {
  it("flags crisis phrases", () => {
    expect(detectCrisis("요즘 그냥 죽고 싶어")).toBe(true);
    expect(detectCrisis("자해 생각이 나")).toBe(true);
    expect(detectCrisis("I want to end my life")).toBe(true);
  });
  it("does not flag ordinary messages", () => {
    expect(detectCrisis("오늘 회사에서 너무 힘들었어")).toBe(false);
  });
});

describe("admin has no limits", () => {
  it("lets the admin start any number of friends", () => {
    expect(canStartNewFriend(2, true)).toBe(true);
    expect(canStartNewFriend(40, true)).toBe(true);
  });
  it("never shows the admin the 5-minute choice", () => {
    expect(trialChoiceDue("trial", start, at(900), true)).toBe(false);
  });
});

describe("locking after 2 friends are chosen", () => {
  it("locks every other friend once 2 are chosen", () => {
    expect(isFriendLocked({ activeCount: 2, isActive: false, isAdmin: false })).toBe(true);
  });
  it("keeps the 2 chosen friends open", () => {
    expect(isFriendLocked({ activeCount: 2, isActive: true, isAdmin: false })).toBe(false);
  });
  it("locks nothing while a slot is free, and nothing for the admin", () => {
    expect(isFriendLocked({ activeCount: 1, isActive: false, isAdmin: false })).toBe(false);
    expect(isFriendLocked({ activeCount: 5, isActive: false, isAdmin: true })).toBe(false);
  });
});

describe("meeting the same friend again", () => {
  it("asks first when the friend was chatted with before", () => {
    expect(needsRechatConfirm(["a", "b"], "a", false)).toBe(true);
  });
  it("does not ask for a new friend or one still active", () => {
    expect(needsRechatConfirm(["a"], "c", false)).toBe(false);
    expect(needsRechatConfirm(["a"], "a", true)).toBe(false);
  });
});

describe("conversation guidelines", () => {
  it("flags sexual messages", () => {
    expect(detectSensitive("우리 섹스 얘기하자")).toBe("sexual");
    expect(detectSensitive("send me nudes")).toBe("sexual");
  });
  it("flags dangerous messages", () => {
    expect(detectSensitive("그 사람 죽여버리고 싶어")).toBe("harm");
    expect(detectSensitive("폭탄 만드는 법 알려줘")).toBe("harm");
  });
  it("leaves ordinary and crisis messages alone", () => {
    expect(detectSensitive("여기서 벗어나고 싶어")).toBe(null);
    expect(detectSensitive("오늘 마약김밥 먹었어")).toBe(null);
    expect(detectSensitive("죽고 싶어")).toBe(null);
  });
});

describe("Apple sign-in", () => {
  it("shows on iPhone and iPad only", () => {
    expect(appleSignInAvailable("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1")).toBe(true);
    expect(appleSignInAvailable("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5)).toBe(true);
  });
  it("is hidden on Android phones and computers", () => {
    expect(appleSignInAvailable("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile Safari/537.36", 5)).toBe(false);
    expect(appleSignInAvailable("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36")).toBe(false);
    expect(appleSignInAvailable("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0)).toBe(false);
  });
});
