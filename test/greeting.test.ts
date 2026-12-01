import { buildGreeting } from "../src/core/greeting";

describe("buildGreeting", () => {
  it("includes the email", () => {
    expect(buildGreeting("a@b.com")).toBe("Hello from a@b.com");
  });
});