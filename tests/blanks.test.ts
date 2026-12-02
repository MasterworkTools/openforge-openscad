import fs from 'fs';

import { blankChecker } from '../src/lib/openSCAD/blanks';

const dir = __dirname + '/../public/scad/';
const scad = fs.readFileSync(dir + 'bases-wall-primary.scad', 'utf8');
const blanks = fs.readdirSync(dir).filter((f) => /\.blank\.[A-Z]+\.stl$/.test(f));
const options = (name: string) =>
  scad.match(new RegExp(`^${name}\\s*=.*\\[(.*)\\]`, 'm'))![1].split(',').map((o) => o.trim());

test('disables exactly the combos the scad lists in missing_blanks', () => {
  const hasBlank = blankChecker(scad, blanks)!;
  const stem = (t: string) => scad.match(new RegExp(`\\["${t}", "([^"]*)"\\]`))![1];
  const code = (s: string) => s.match(/\((\w+)\)/)![1];
  const disabled = options('TEXTURE').flatMap((t) =>
    options('SIZE').filter((s) => !hasBlank(t, s)).map((s) => `${stem(t)}.blank.${code(s)}.stl`)
  );
  const missing = [...scad.match(/^missing_blanks = \[([\s\S]*?)\];/m)![1].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  expect(missing).toHaveLength(8);
  expect(disabled.sort()).toEqual(missing.sort());
});

test('a new blank on disk becomes available', () => {
  expect(blankChecker(scad, blanks)!('Facade - Upper Level', '4x (Q)')).toBe(false);
  const more = [...blanks, 'facade.upper_level.blank.Q.stl'];
  expect(blankChecker(scad, more)!('Facade - Upper Level', '4x (Q)')).toBe(true);
});

test('labels the tables do not know stay enabled', () => {
  const hasBlank = blankChecker(scad, blanks)!;
  expect(hasBlank('No Such Texture', '4x (Q)')).toBe(true);
  expect(hasBlank('Facade - Upper Level', 'No Such Size')).toBe(true);
});

test('indented table closers parse; one table alone is not checked', () => {
  const t = 'texture_files = [\n  ["Brick",\n   "brick"\n  ],\n  ["Stone", "stone"],\n  ];\n';
  const s = 'size_data = [\n  ["2x (A)", 2, "A"],\n  ["4x (Q)", 4, "Q"]\n  ];\n';
  expect(blankChecker(t + s, ['stone.blank.A.stl'])!('Stone', '4x (Q)')).toBe(false);
  expect(blankChecker(t, ['stone.blank.A.stl'])).toBeNull();
  expect(blankChecker(s, ['stone.blank.A.stl'])).toBeNull();
});

test('files without texture tables are not checked', () => {
  expect(blankChecker(fs.readFileSync(dir + 'bases-square.scad', 'utf8'), blanks)).toBeNull();
});
