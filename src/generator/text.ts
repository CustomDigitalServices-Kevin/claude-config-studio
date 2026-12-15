/** Helpers texte purs, sans dependance DOM, pour le generateur. */

// Plage des diacritiques combinants (U+0300 a U+036F), echappee pour eviter
// tout probleme d'encodage du fichier source.
const COMBINING_DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");

/** Slug ASCII sûr pour noms de dossier/fichier. */
export function slugify(input: string): string {
  const normalized = input.trim().toLowerCase().normalize("NFD").replace(COMBINING_DIACRITICS, "");
  const slug = normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
  if (reserved.test(slug) || reserved.test(normalized.split(".")[0].trim())) {
    return `project-${slug}`;
  }
  return slug.length > 0 ? slug : "project";
}

export const LINE_ENDING = /\r\n|[\r\n]/;

export function countLines(text: string): number {
  return text.split(LINE_ENDING).length;
}

/** Separate sections without collapsing blank lines inside user content. */
export function joinSections(sections: string[]): string {
  const body = sections
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .join("\n\n");
  return body + "\n";
}

/** Bloc de citation Markdown (chaque ligne prefixee par "> "). */
export function quote(lines: string[]): string {
  return lines
    .filter((l) => l.trim().length > 0)
    .map((l) => `> ${l}`)
    .join("\n");
}
