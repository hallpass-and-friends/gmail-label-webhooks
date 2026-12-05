import type { IRule } from "./rule-types";

// A header value can include {{NAME}} to pull a value from Script properties at send time,
// so API keys and tokens never sit in the Sheet. NAME follows the same rule as Secret name.
const reference = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;
const anyBraces = /\{\{([^}]*)\}\}/g;

export const propertyReferences = {
  invalidIn,
  usedBy,
  resolveHeaders,
} as const;

export type ResolvedHeaders = { kind: "ok"; headers: Record<string, string> } | { kind: "missing"; names: string[] } | { kind: "invalid"; header: string };

// {{…}} pieces that aren't valid property names, e.g. {{crm key}}; reported by Check rules.
function invalidIn(value: string): string[] {
  return [...value.matchAll(anyBraces)].map((match) => match[1]).filter((name) => !/^[A-Z][A-Z0-9_]*$/.test(name));
}

// Every Script property a rule needs: its signing secret plus any referenced in its headers.
function usedBy(rule: IRule): string[] {
  const names = new Set([rule.secretName]);
  for (const value of Object.values(rule.headers)) {
    for (const match of value.matchAll(reference)) {
      names.add(match[1]);
    }
  }
  return [...names];
}

// Replaces each {{NAME}} with its property value. A missing property, or a value with a line break
// (which would let it add headers of its own), stops the delivery instead of sending something wrong.
function resolveHeaders(headers: Record<string, string>, lookup: (name: string) => string | null): ResolvedHeaders {
  const missing = new Set<string>();
  const resolved: Record<string, string> = {};
  for (const [header, value] of Object.entries(headers)) {
    resolved[header] = value.replace(reference, (_whole, name: string) => {
      const found = lookup(name);
      if (found === null) {
        missing.add(name);
        return "";
      }
      return found;
    });
    if (/[\r\n]/.test(resolved[header])) {
      return { kind: "invalid", header };
    }
  }
  return missing.size > 0 ? { kind: "missing", names: [...missing] } : { kind: "ok", headers: resolved };
}
