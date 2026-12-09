// Splits an address header such as `"Ruiz, Dana" <dana@example.com>, ops@example.com` into its addresses.
// A comma inside a quoted display name or inside angle brackets belongs to that address, so it doesn't split.
export function splitAddressList(header: string): string[] {
  const addresses: string[] = [];
  let current = "";
  let inQuotes = false;
  let inAngles = false;

  for (const character of header) {
    if (character === '"') {
      inQuotes = !inQuotes;
    } else if (character === "<" && !inQuotes) {
      inAngles = true;
    } else if (character === ">" && !inQuotes) {
      inAngles = false;
    }

    if (character === "," && !inQuotes && !inAngles) {
      addresses.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  addresses.push(current);

  return addresses.map((address) => address.trim()).filter((address) => address !== "");
}