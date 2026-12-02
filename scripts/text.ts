/** Shared text normalization for source verification. */
export function normalizeText(s: string): string {
  return s
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&minus;|&#8722;/g, "-")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/[    ​­]/g, " ")
    .replace(/[−]/g, "-")
    .replace(/[‘’׳]/g, "'")
    .replace(/[“”״]/g, '"')
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/(\d) (?=\d{3}\b)/g, "$1")
    .replace(/\[\s*(\d+|[a-z]|note \d+|citation needed)\s*\]/gi, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<sup[^>]*class="reference"[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, " ");
}


export function normalizeTextForPeek(html: string): string {
  return normalizeText(htmlToText(html));
}
