import { isOwnMessage } from "../src/core";

const own = ["office@tidewater.example", "Billing@Tidewater.example"];

describe("isOwnMessage", () => {
  it.each<[string, boolean]>([
    ["Tidewater Office <office@tidewater.example>", true],
    ["office@tidewater.example", true],
    ["OFFICE@TIDEWATER.EXAMPLE", true],
    ["Billing <billing@tidewater.example>", true],
    ["Dana Ruiz <dana@example.com>", false],
    ["office@tidewater.example.evil.com", false],
    ['"office@tidewater.example" <someone@else.com>', false],
  ])("%s → %s", (from, expected) => {
    expect(isOwnMessage(from, own)).toBe(expected);
  });
});
