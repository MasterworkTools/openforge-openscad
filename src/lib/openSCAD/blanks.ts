// Every *.blank.<SIZE>.stl in public/scad, comma-separated; esbuild.app.mjs fills it in at build time.
export const scadBlanks: string[] = '__SCAD_BLANKS'.split(',').filter(Boolean);

// texture_files rows are ["Label", "stem"] and size_data rows ["Label", n, "CODE"]: map each label to its last string.
function table(code: string, name: string): Map<string, string> {
  const body = code.match(new RegExp(`^${name}\\s*=\\s*\\[([\\s\\S]*?)^\\s*\\]\\s*;`, 'm'))?.[1] ?? '';
  return new Map(
    [...body.matchAll(/\[\s*"([^"]*)"[^\]]*"([^"]*)"\s*\]/g)].map((m) => [m[1], m[2]])
  );
}

// Whether a TEXTURE x SIZE pair has a blank, or null when the scad has no texture tables.
// Labels the tables don't know count as available, so the scad's own assert stays the judge.
export function blankChecker(code: string, blanks: string[]) {
  const stems = table(code, 'texture_files');
  const sizes = table(code, 'size_data');
  if (!stems.size || !sizes.size) return null;
  return (texture: string, size: string) => {
    const stem = stems.get(texture);
    const sizeCode = sizes.get(size);
    return !stem || !sizeCode || blanks.includes(`${stem}.blank.${sizeCode}.stl`);
  };
}
