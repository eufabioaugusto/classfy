export function sourceUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function readingParts(body: string) {
  const lines = body.split(/\r?\n/);
  const explicit = lines.findIndex(line => line.startsWith("Fonte: "));
  if (explicit >= 0) {
    const source = lines.splice(explicit, 1)[0].slice(7);
    return { text: lines.join("\n"), source, external: true };
  }
  const index = lines.findIndex(line => /^(?:[^:]+:\s*)?https:\/\/\S+$/i.test(line.trim()));
  if (index < 0) return { text: body, source: "", external: false };
  const source = lines[index].trim().replace(/^[^:]+:\s*(?=https:\/\/)/i, "");
  if (!sourceUrl(source)) return { text: body, source: "", external: false };
  lines.splice(index, 1);
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n").trim(), source, external: true };
}
