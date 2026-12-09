import { splitAddressList } from "../src/core";

describe("splitAddressList", () => {
  it("splits a plain list of addresses", () => {
    expect(splitAddressList("a@example.com, b@example.com")).toEqual(["a@example.com", "b@example.com"]);
  });

  it("keeps a comma inside a quoted display name", () => {
    expect(splitAddressList('"Ruiz, Dana" <dana@example.com>, ops@example.com')).toEqual([
      '"Ruiz, Dana" <dana@example.com>',
      "ops@example.com",
    ]);
  });

  it("returns nothing for an empty header", () => {
    expect(splitAddressList("")).toEqual([]);
  });

  it("drops empty entries left by stray commas", () => {
    expect(splitAddressList("a@example.com, , b@example.com,")).toEqual(["a@example.com", "b@example.com"]);
  });
});