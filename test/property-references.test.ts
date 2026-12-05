import { propertyReferences } from "../src/core";
import { factories } from "./support/factories";

const properties: Record<string, string> = { CRM_API_KEY: "key-123", TOKEN: "abc" };
const lookup = (name: string): string | null => properties[name] ?? null;

describe("propertyReferences.usedBy", () => {
  it("lists the secret plus every property the headers refer to, once each", () => {
    const rule = factories.rule({
      headers: { "X-Api-Key": "{{CRM_API_KEY}}", Authorization: "Bearer {{TOKEN}}", "X-Again": "{{TOKEN}}", "X-Source": "gmail" },
    });

    expect(propertyReferences.usedBy(rule)).toEqual(["JOBS_SECRET", "CRM_API_KEY", "TOKEN"]);
  });
});

describe("propertyReferences.resolveHeaders", () => {
  it("fills references, including inside a longer value, and leaves plain values alone", () => {
    const resolved = propertyReferences.resolveHeaders({ "X-Api-Key": "{{CRM_API_KEY}}", Authorization: "Bearer {{TOKEN}}", "X-Source": "gmail" }, lookup);

    expect(resolved).toEqual({ kind: "ok", headers: { "X-Api-Key": "key-123", Authorization: "Bearer abc", "X-Source": "gmail" } });
  });

  it("reports every missing property instead of sending a blank value", () => {
    expect(propertyReferences.resolveHeaders({ A: "{{NOPE}}", B: "{{ALSO_NOPE}} {{TOKEN}}" }, lookup)).toEqual({
      kind: "missing",
      names: ["NOPE", "ALSO_NOPE"],
    });
  });

  it("refuses a property value that would add a line break to the header", () => {
    expect(propertyReferences.resolveHeaders({ "X-Note": "{{BAD}}" }, () => "a\r\nX-Evil: 1")).toEqual({ kind: "invalid", header: "X-Note" });
  });
});

describe("propertyReferences.invalidIn", () => {
  it.each<[string, string[]]>([
    ["{{CRM_API_KEY}}", []],
    ["Bearer {{TOKEN}}", []],
    ["{{crm key}}", ["crm key"]],
    ["{{1KEY}} and {{OK}}", ["1KEY"]],
    ["no references", []],
  ])("%p → %p", (value, expected) => {
    expect(propertyReferences.invalidIn(value)).toEqual(expected);
  });
});
