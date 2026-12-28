import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateData, validateSeason } from '../js/data-service.js';
import { download, normalize } from '../scripts/football-data-client.js';

function read(name) {
  return JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
}

test('la copia incluida en el sitio contiene una temporada completa', () => {
  validateSeason(read('standings'), read('matches'));
});

// Calendario de doble vuelta independiente de los ficheros que actualiza Actions.
function fixture() {
  const competition = { code: 'PD' };
  const season = { id: 33, startDate: '2025-08-15', endDate: '2026-05-24', currentMatchday: 1 };
  const table = Array.from({ length: 20 }, (_, i) => ({
    team: { id: i + 1, name: 'Equipo ' + i, crest: null }, position: i + 1,
    points: 0, playedGames: 0, won: 0, draw: 0, lost: 0, goalDifference: 0,
  }));
  const matches = [];
  const ring = table.map(t => t.team);
  for (let day = 1; day <= 38; day++) {
    for (let i = 0; i < 10; i++) {
      const pair = [ring[i], ring[19 - i]];
      const [homeTeam, awayTeam] = day > 19 ? pair.reverse() : pair;
      matches.push({
        id: matches.length + 1, season, competition, homeTeam, awayTeam, matchday: day,
        utcDate: null, status: 'SCHEDULED', score: { fullTime: { home: null, away: null } },
      });
    }
    ring.splice(1, 0, ring.pop());
  }
  return [
    { season, competition, standings: [{ type: 'HOME' }, { type: 'TOTAL', table }] },
    { competition, filters: { season: '2025' }, resultSet: { count: matches.length }, matches },
  ];
}

test('conserva el resultado 0–0 y selecciona la tabla TOTAL', () => {
  const [standings, calendar] = fixture();
  Object.assign(calendar.matches[0], {
    status: 'FINISHED', utcDate: '2025-08-15T20:00:00Z', score: { fullTime: { home: 0, away: 0 } },
  });
  const result = normalize(standings, calendar);
  assert.equal(result.table.season, '2025/26');
  assert.equal(result.calendar.updatedAt, result.table.updatedAt);
  assert.deepEqual(result.calendar.matches[0].score, { home: 0, away: 0 });
  assert.equal(result.calendar.matches[1].score, null);
  assert.equal(result.table.teams.length, 20);
});

test('rechaza datos parciales, temporadas mezcladas y campos incoherentes', () => {
  const corruptions = [
    s => { s.standings.length = 0; },
    s => { s.standings[1].table[0].position = 2; },
    s => { s.standings[1].table[0].won = 4; },
    s => { s.standings[1].table[0].team.crest = 'javascript:void(0)'; },
    (s, c) => { c.filters.season = '2024'; },
    (s, c) => { c.matches.pop(); c.resultSet.count--; },
    (s, c) => { c.matches[0].id = 2; },
    (s, c) => { c.matches[0].homeTeam = { id: 500 }; },
    (s, c) => { c.matches[0].matchday = 2; },
    (s, c) => { c.matches[0].utcDate = 'ayer'; },
    (s, c) => { c.matches[0].status = 'FINISHED'; c.matches[0].utcDate = '2025-08-15T20:00:00Z'; },
    (s, c) => { c.matches[0].status = 'UNKNOWN'; },
    (s, c) => { c.matches[0].season = { id: 1 }; },
  ];
  for (const corrupt of corruptions) {
    const data = fixture();
    corrupt(...data);
    assert.throws(() => normalize(...data));
  }
  assert.throws(() => normalize({}, {}));
});

test('la lectura tolera ausencias pero no mezcla sincronizaciones', () => {
  const { table, calendar } = normalize(...fixture());
  table.teams = [];
  validateData(table, calendar);
  table.updatedAt = '2000-01-01T00:00:00Z';
  assert.throws(() => validateData(table, calendar));
});

test('realiza exactamente dos consultas autenticadas sin filtros de jornada', async () => {
  const urls = [];
  const responses = fixture();
  const result = await download('test-secret', async (url, options) => {
    urls.push(url);
    assert.equal(options.headers['X-Auth-Token'], 'test-secret');
    const data = responses.shift();
    return { ok: true, json: async () => data };
  });
  assert.deepEqual(urls, ['standings', 'matches'].map(path =>
    'https://api.football-data.org/v4/competitions/PD/' + path));
  assert.equal(JSON.stringify(result).includes('test-secret'), false);
});

test('rechaza clave ausente, errores HTTP y respuestas que reflejan la clave', async () => {
  await assert.rejects(download('  ', async () => {}), /Falta/);
  await assert.rejects(download('test-secret', async () => ({ ok: false, status: 429 })), /HTTP 429/);
  const responses = fixture();
  responses[0].standings[1].table[0].team.name = 'test-secret';
  await assert.rejects(download('test-secret', async () => {
    const data = responses.shift();
    return { ok: true, json: async () => data };
  }), /Contenido/);
});