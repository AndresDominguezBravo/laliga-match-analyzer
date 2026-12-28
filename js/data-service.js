import { leagueSize, statuses } from './config.js';

const integer = Number.isSafeInteger;
const positive = n => integer(n) && n > 0;
const natural = n => integer(n) && n >= 0;
const timestamp = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s.slice(0, 10));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateData(table, calendar) {
  check(/^\d{4}\/\d{2}$/.test(table.season) && table.season === calendar.season
    && timestamp(table.updatedAt) && table.updatedAt === calendar.updatedAt
    && table.demo === calendar.demo, 'Archivos incompatibles');
  const { teams } = table;
  const { matches, currentMatchday } = calendar;
  check(Array.isArray(teams) && Array.isArray(matches)
    && (currentMatchday === null || positive(currentMatchday)), 'Formato incorrecto');
  const ids = new Set();
  const positions = new Set();
  for (const t of teams) {
    check(positive(t.id) && !ids.has(t.id) && positive(t.position) && !positions.has(t.position)
      && typeof t.name === 'string' && t.name.trim()
      && (t.crest === null || (typeof t.crest === 'string' && /^https:\/\/crests\.football-data\.org\/[\w.-]+$/.test(t.crest)))
      && [t.playedGames, t.won, t.draw, t.lost].every(natural)
      && t.playedGames === t.won + t.draw + t.lost
      && integer(t.points) && integer(t.goalDifference), 'Clasificación inválida');
    ids.add(t.id);
    positions.add(t.position);
  }
  const seen = new Set();
  for (const m of matches) {
    check(positive(m.id) && !seen.has(m.id) && positive(m.matchday)
      && positive(m.homeId) && positive(m.awayId) && m.homeId !== m.awayId
      && typeof m.status === 'string' && Object.hasOwn(statuses, m.status)
      && (timestamp(m.utcDate) || (m.utcDate === null && !['FINISHED', 'TIMED', 'IN_PLAY'].includes(m.status)))
      && (m.score === null ? m.status !== 'FINISHED' : natural(m.score.home) && natural(m.score.away)),
    'Partido inválido');
    seen.add(m.id);
  }
}

// En el navegador se admiten listas vacías y referencias a clubes ausentes.
// La sincronización exige una temporada íntegra antes de reemplazar la anterior.
export function validateSeason(table, calendar) {
  validateData(table, calendar);
  const rounds = 2 * (leagueSize - 1);
  const teams = new Set(table.teams.map(t => t.id));
  check(teams.size === leagueSize && table.teams.every(t => t.position <= leagueSize && t.playedGames <= rounds)
    && calendar.currentMatchday <= rounds, 'Tabla incompleta');
  const pairs = new Set();
  const slots = new Set();
  check(calendar.matches.length === leagueSize * (leagueSize - 1), 'Calendario incompleto');
  for (const m of calendar.matches) {
    const pair = m.homeId + '/' + m.awayId;
    check(m.matchday <= rounds && !pairs.has(pair), 'Cruce inválido');
    pairs.add(pair);
    for (const id of [m.homeId, m.awayId]) {
      const slot = m.matchday + '/' + id;
      check(teams.has(id) && !slots.has(slot), 'Equipo ausente o repetido en la jornada');
      slots.add(slot);
    }
  }
}

export async function loadData() {
  const [table, calendar] = await Promise.all(['standings', 'matches'].map(async name => {
    const response = await fetch('./data/' + name + '.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Error de lectura');
    return response.json();
  }));
  validateData(table, calendar);
  return { table, calendar };
}