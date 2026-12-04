import { accessKeys } from "../src/endpoints";

describe("accessKeys", () => {
  it("creates secrets and view keys in the expected shapes", () => {
    expect(accessKeys.newSecret()).toMatch(/^[0-9a-f]{64}$/);
    expect(accessKeys.newViewKey()).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(accessKeys.newViewKey()).not.toBe(accessKeys.newViewKey());
  });

  it("checks a view key against its stored hash", () => {
    const stored = accessKeys.hash("abc");

    expect(accessKeys.matchesHash("abc", stored)).toBe(true);
    expect(accessKeys.matchesHash("abd", stored)).toBe(false);
  });

  it.each<[string | null, string | undefined, boolean]>([
    ["token", "token", true],
    ["token", "other", false],
    ["tok", "token", false],
    [null, "token", false],
    ["token", undefined, false],
    ["", "", false],
  ])("token %p against %p → %p", (candidate, expected, result) => {
    expect(accessKeys.matchesToken(candidate, expected)).toBe(result);
  });
});
