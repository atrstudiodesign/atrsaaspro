const artworkLine = /(?:^|\n)\[Arte ATR\] ([^\r\n]+)$/;

export function artworkUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

// Keep editorial notes compatible with the existing posts API. Only the tagged
// final line belongs to the artwork control. All preceding notes are preserved.
export function readArtwork(notes = "") {
  return artworkUrl(String(notes ?? "").match(artworkLine)?.[1]);
}

export function writeArtwork(notes, link) {
  const original = String(notes ?? "");
  const content = readArtwork(original) ? original.replace(artworkLine, "") : original;
  return link ? [content, "[Arte ATR] " + link].filter(Boolean).join("\n") : content;
}

export function artworkType(link) {
  const path = new URL(link).pathname.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|avif)$/.test(path)) return "image";
  if (/\.(mp4|webm)$/.test(path)) return "video";
  return "link";
}
