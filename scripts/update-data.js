import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { download } from './football-data-client.js';

export async function save(dir, { table, calendar }) {
  const temp = await mkdtemp(join(dir, '.sync-'));
  const standings = join(dir, 'standings.json');
  try {
    const previous = await readFile(standings);
    const staged = join(temp, 'standings.json');
    const matches = join(temp, 'matches.json');
    await writeFile(staged, JSON.stringify(table, null, 2) + '\n');
    await writeFile(matches, JSON.stringify(calendar, null, 2) + '\n');
    await rename(staged, standings);
    try {
      await rename(matches, join(dir, 'matches.json'));
    } catch (error) {
      await writeFile(staged, previous);
      await rename(staged, standings);
      throw error;
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = fileURLToPath(new URL('../data/', import.meta.url));
  try {
    const data = await download(process.env.FOOTBALL_DATA_API_KEY);
    await save(dir, data);
    console.log('Clasificación y calendario actualizados.');
  } catch (error) {
    // Nunca imprimir cuerpos, cabeceras ni excepciones de transporte.
    const reason = /^HTTP \d{3}$/.test(error.message) ? error.message : 'revisa la clave, la conexión y los datos';
    console.error('Sincronización fallida (' + reason + ').');
    process.exitCode = 1;
  }
}
