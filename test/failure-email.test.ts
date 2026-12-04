import { buildFailureEmail, type ILogEntry } from "../src/core";

const failure: ILogEntry = {
  time: new Date("2026-12-04T16:00:00Z"),
  event: "failed",
  ruleId: "work-order-to-jobs",
  messageId: "m1",
  subject: "Repair request: leaking water heater",
  attempt: 5,
  statusCode: 503,
  detail: "HTTP 503: down",
};

describe("buildFailureEmail", () => {
  it("sends nothing when nothing failed", () => {
    expect(buildFailureEmail([], "https://sheet")).toBeNull();
  });

  it("lists each failure with its rule, error and Gmail link, then what to do", () => {
    const email = buildFailureEmail([failure], "https://sheet");

    expect(email?.subject).toBe("Gmail Label Rules: 1 delivery failed");
    expect(email?.body).toContain("• Repair request: leaking water heater");
    expect(email?.body).toContain("Rule: work-order-to-jobs");
    expect(email?.body).toContain("Failed after 5 attempt(s): HTTP 503: down");
    expect(email?.body).toContain("https://mail.google.com/mail/#all/m1");
    expect(email?.body).toContain("Retry failed deliveries");
    expect(email?.body).toContain("https://sheet");
  });

  it("words abandoned deliveries differently and pluralizes the subject", () => {
    const abandoned: ILogEntry = { ...failure, event: "abandoned", attempt: 0, subject: null, detail: "Script property JOBS_SECRET is not set." };
    const email = buildFailureEmail([failure, abandoned], "https://sheet");

    expect(email?.subject).toBe("Gmail Label Rules: 2 deliveries failed");
    expect(email?.body).toContain("• (email not available)");
    expect(email?.body).toContain("Not sent: Script property JOBS_SECRET is not set.");
  });
});
