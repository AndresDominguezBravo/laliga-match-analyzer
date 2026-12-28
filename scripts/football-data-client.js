import { validateSeason } from '../js/data-service.js';

const base = 'https://api.football-data.org/v4/competitions/PD/';

export function normalize(standings, fixtures, updatedAt = new Date().toISOString()) {
  const { id, startDate, endDate, currentMatchday } = standings.season;
  const year = Number(startDate.slice(0, 4));
  if (standings.competition.code !== 'PD' || fixtures.competition.code !== 'PD'
    || !Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(Date.parse(startDate))
    || !Number.isFinite(Date.parse(endDate)) || Number(endDate.slice(0, 4)) !== year + 1
    || Number(fixtures.filters.season) !== year || fixtures.resultSet.count !== fixtures.matches.length) {
    throw new Error('Competición o temporada incorrecta');
  }
  const meta = { season: year + '/' + endDate.slice(2, 4), updatedAt };
  const total = standings.standings.find(s => s.type === 'TOTAL');
  const teams = total.table.map(({ team, position, points, playedGames, won, draw, lost, goalDifference }) => ({
    id: team.id, name: team.name, crest: team.crest ?? null,
    position, points, playedGames, won, draw, lost, goalDifference,
  })).sort((a, b) => a.position - b.position);

  const matches = fixtures.matches.map(m => {
    if (m.season.id !== id || m.competition.code !== 'PD') throw new Error('Partido de otra temporada');
    const { home, away } = m.score.fullTime;
    return {
      id: m.id, matchday: m.matchday, utcDate: m.utcDate, status: m.status,
      homeId: m.homeTeam.id, awayId: m.awayTeam.id,
      score: home === null && away === null ? null : { home, away },
    };
  });
  const table = { ...meta, teams };
  const calendar = { ...meta, currentMatchday: currentMatchday ?? null, matches };
  validateSeason(table, calendar);
  return { table, calendar };
}

export async function download(token, request = fetch) {
  if (!token?.trim()) throw new Error('Falta FOOTBALL_DATA_API_KEY');
  async function get(resource) {
    const response = await request(base + resource, {
      headers: { 'X-Auth-Token': token },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }
  const [standings, fixtures] = await Promise.all([get('standings'), get('matches')]);
  const data = normalize(standings, fixtures);
  if (JSON.stringify(data).includes(token)) throw new Error('Contenido inesperado');
  return data;
}