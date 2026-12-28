import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, currentDay, filterMatches, matchdays, nextMatchday } from '../js/match-analyzer.js';

const teams = Array.from({ length: 20 }, (_, i) => ({ id: 100 - i, position: i + 1, name: 'Club' }));
function game(id, home, away, matchday = 1, status = 'TIMED', utcDate = '2026-09-11T12:00:00Z') {
  return { id, homeId: 101 - home, awayId: 101 - away, matchday, status, utcDate };
}

test('usa los ID aunque los nombres coincidan y la tabla esté desordenada', () => {
  const games = [game(1, 1, 20), game(2, 1, 12), game(3, 18, 3), game(4, 5, 7)];
  const rows = analyze([...teams].reverse(), games);
  assert.deepEqual(rows.map(m => m.difference), [19, 15, 11, 2]);
  assert.equal(rows[1].home.position, 18);
  assert.equal(rows[1].away.position, 3);
  assert.equal(rows[1].better.position, 3);
  assert.equal(rows[1].worse.position, 18);
  assert.equal(rows[0].imbalance, 100);
  assert.equal(rows[3].imbalance, 2 / 19 * 100);
});

test('la localía no altera el índice y el denominador depende del tamaño de la liga', () => {
  const rows = analyze(teams.slice(0, 5), [game(1, 1, 3), game(2, 3, 1)]);
  assert.deepEqual(rows.map(m => m.imbalance), [50, 50]);
  assert.equal(rows[0].better, rows[1].better);
});

test('límites de las cuatro bandas', () => {
  const rows = analyze(teams, [4, 5, 9, 10, 14, 15].map(d => game(d, 1, d + 1)));
  assert.deepEqual(rows.map(m => m.level.min), [15, 10, 10, 5, 5, 0]);
});

test('desempata por fecha e ID, dejando al final fechas pendientes y equipos desconocidos', () => {
  const rows = analyze(teams, [
    game(9, 1, 10), game(5, 1, 10, 1, 'POSTPONED', null), game(4, 4, 13),
    game(2, 1, 10, 1, 'FINISHED', '2026-09-01T10:00:00Z'), game(1, 2, 21),
  ]);
  assert.deepEqual(rows.map(m => m.id), [2, 4, 9, 5, 1]);
  assert.equal(rows.at(-1).difference, null);
  assert.equal(rows.at(-1).imbalance, null);
  assert.equal(rows.at(-1).better, null);
});

test('clasificación vacía y jornada sin partidos', () => {
  const rows = analyze([], [game(1, 1, 2)]);
  assert.equal(rows[0].difference, null);
  assert.equal(filterMatches(rows, { day: 1 }).length, 1);
  assert.equal(filterMatches(rows, { minGap: 1 }).length, 0);
  assert.equal(currentDay([], null), null);
  assert.deepEqual(matchdays([]), []);
});

test('combina jornada, estado y límites inclusivos de diferencia y puestos', () => {
  const rows = analyze(teams, [
    game(1, 20, 1, 3), game(2, 16, 3, 2, 'POSTPONED', null), game(3, 1, 10, 2), game(4, 5, 19, 2),
  ]);
  assert.deepEqual(matchdays(rows), [2, 3]);
  assert.deepEqual(filterMatches(rows, { day: 2, minGap: 13 }).map(m => m.id), [4, 2]);
  assert.deepEqual(filterMatches(rows, { day: 2, bestMax: 3, worstMin: 16 }).map(m => m.id), [2]);
  assert.deepEqual(filterMatches(rows, { status: 'POSTPONED' }).map(m => m.id), [2]);
});

test('un aplazado anterior no desplaza la jornada de referencia', () => {
  const games = [game(1, 1, 2, 1, 'POSTPONED', null), game(2, 3, 4, 2, 'FINISHED'), game(3, 5, 6, 3)];
  assert.equal(currentDay(games, 2), 3);
  assert.equal(currentDay(games, 1), 1);
  assert.equal(currentDay(games, null, 0), 3);
  games[2].status = 'SUSPENDED';
  assert.equal(currentDay(games, 3), 3);
  games[2].status = 'FINISHED';
  assert.equal(currentDay(games, 3), 3);
});

test('el botón de próximo partido elige la jornada del próximo encuentro fechado', () => {
  const now = Date.parse('2026-09-10T12:00:00Z');
  const games = [
    game(1, 1, 2, 17, 'FINISHED', '2026-09-01T10:00:00Z'),
    game(2, 3, 4, 23, 'TIMED', '2026-09-12T10:00:00Z'),
    game(3, 5, 6, 18, 'SCHEDULED', '2026-09-11T10:00:00Z'),
    game(4, 7, 8, 19, 'POSTPONED', '2026-09-10T13:00:00Z'),
    game(5, 9, 10, 20, 'SCHEDULED', null),
  ];
  assert.equal(nextMatchday(games, now), 18);
  assert.equal(nextMatchday(games.filter(match => match.id !== 3), now), 23);
  assert.equal(nextMatchday(games.filter(match => match.id !== 2 && match.id !== 3), now), null);
});
