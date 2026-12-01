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

test('files without texture tables are not checked', () => {
  expect(blankChecker(fs.readFileSync(dir + 'bases-square.scad', 'utf8'), blanks)).toBeNull();
});
