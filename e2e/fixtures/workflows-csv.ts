/** @format */

/** Small independent RFC 4180 reader for assertions, including quoted commas,
 * doubled quotes, BOM and multiline answers. Never split CSV on newlines.
 */
export function readWorkflowCsv(input: string): Record<string, string>[] {
  const text = input.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { record.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      records.push([...record, field]); record = []; field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Unclosed quoted CSV field.");
  if (field || record.length) records.push([...record, field]);
  const header = records.shift();
  if (!header || new Set(header).size !== header.length) throw new Error("Invalid CSV header.");
  return records.map((row) => {
    if (row.length !== header.length) throw new Error("Incomplete CSV row.");
    return Object.fromEntries(header.map((name, i) => [name, row[i]!]));
  });
}