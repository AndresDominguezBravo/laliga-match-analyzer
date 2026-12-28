import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { save } from '../scripts/update-data.js';

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'laliga-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'standings.json'), 'anterior');
  return dir;
}

const data = { table: { teams: [] }, calendar: { matches: [] } };

test('sustituye ambos archivos y limpia los temporales', async t => {
  const dir = await setup(t);
  await writeFile(join(dir, 'matches.json'), 'anterior');
  await save(dir, data);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'standings.json'), 'utf8')), data.table);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'matches.json'), 'utf8')), data.calendar);
  assert.deepEqual((await readdir(dir)).sort(), ['matches.json', 'standings.json']);
});

test('restaura la tabla si no se puede sustituir el calendario', async t => {
  const dir = await setup(t);
  await mkdir(join(dir, 'matches.json'));
  await assert.rejects(save(dir, data));
  assert.equal(await readFile(join(dir, 'standings.json'), 'utf8'), 'anterior');
  assert.deepEqual((await readdir(dir)).sort(), ['matches.json', 'standings.json']);
});