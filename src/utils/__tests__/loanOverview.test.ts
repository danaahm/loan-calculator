import { reminderForProfile } from "../loanOverview";
import { reminder } from "./fixtures";

describe("reminderForProfile", () => {
  const linked = (id: string, overrides = {}) =>
    reminder({ id, linkedProfileId: "home", ...overrides });

  it("finds the reminder that follows a loan", () => {
    const list = [reminder({ id: "a", linkedProfileId: "car" }), linked("b")];
    expect(reminderForProfile(list, "home")?.id).toBe("b");
  });

  it("finds one whose alerts are off, but prefers one that sends them", () => {
    const quiet = linked("quiet", { notificationsEnabled: false });
    expect(reminderForProfile([quiet], "home")?.id).toBe("quiet");
    expect(reminderForProfile([quiet, linked("loud")], "home")?.id).toBe("loud");
  });

  it("leaves out archived, finished and unlinked reminders", () => {
    const list = [
      linked("a", { status: "archived" }),
      linked("b", { status: "completed" }),
      reminder({ id: "c", linkedProfileId: null }),
    ];
    expect(reminderForProfile(list, "home")).toBeNull();
  });
});
