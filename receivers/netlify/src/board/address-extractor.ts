// Pulls a service address out of an email so a job card can show where to go. A labeled line wins;
// otherwise the first thing shaped like a US street address. Null when neither is found.
const labeledLine = /^\s*(?:service\s+)?address\s*[:\-]\s*(.+)$/im;
const streetAddress =
  /\b\d{1,6}\s+(?:[A-Z][A-Za-z.'-]*\s+){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Ter|Terrace|Cir|Circle|Hwy|Highway)\b\.?(?:,?\s+(?:Apt|Unit|Suite|#)\s*[\w-]+)?/;

const maxLength = 120;

export function extractAddress(text: string | null): string | null {
  if (!text) {
    return null;
  }
  const labeled = labeledLine.exec(text);
  if (labeled) {
    return tidy(labeled[1]);
  }
  const street = streetAddress.exec(text);
  return street ? tidy(street[0]) : null;
}

function tidy(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}
