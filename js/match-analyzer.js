import { levels } from './config.js';

export function analyze(teams, matches) {
  const byId = new Map(teams.map(team => [team.id, team]));
  return matches.map(match => {
    const home = byId.get(match.homeId);
    const away = byId.get(match.awayId);
    const valid = home && away && teams.length > 1
      && home.position <= teams.length && away.position <= teams.length;
    const difference = valid ? Math.abs(home.position - away.position) : null;
    const homeHigher = valid && home.position < away.position;
    return {
      ...match, home, away, difference,
      better: valid ? (homeHigher ? home : away) : null,
      worse: valid ? (homeHigher ? away : home) : null,
      imbalance: valid ? difference / (teams.length - 1) * 100 : null,
      level: valid ? levels.findLast(level => difference >= level.min) : null,
    };
  }).sort((a, b) =>
    (b.difference ?? -1) - (a.difference ?? -1)
    || (Date.parse(a.utcDate) || Infinity) - (Date.parse(b.utcDate) || Infinity)
    || a.id - b.id
  );
}

export function filterMatches(matches, { day, minGap, status, bestMax, worstMin }) {
  return matches.filter(m =>
    (!day || m.matchday === day)
    && (!status || m.status === status)
    && (minGap == null || (m.difference != null && m.difference >= minGap))
    && (!bestMax || m.better?.position <= bestMax)
    && (!worstMin || m.worse?.position >= worstMin)
  );
}

export function matchdays(matches) {
  return [...new Set(matches.map(m => m.matchday))].sort((a, b) => a - b);
}

const closed = new Set(['FINISHED', 'CANCELLED', 'AWARDED']);

export function currentDay(matches, reportedDay, now = Date.now()) {
  const days = matchdays(matches);
  const pending = matches.filter(m => !closed.has(m.status));
  // La jornada de la API evita volver atrás por un aplazado aislado.
  if (days.includes(reportedDay)) {
    const next = days.find(day => day >= reportedDay && pending.some(m => m.matchday === day));
    return next ?? reportedDay;
  }
  const active = pending.find(m => ['IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'].includes(m.status));
  if (active) return active.matchday;
  const upcoming = pending.filter(m => ['TIMED', 'SCHEDULED'].includes(m.status)
    && Date.parse(m.utcDate) >= now).sort((a, b) => Date.parse(a.utcDate) - Date.parse(b.utcDate));
  return upcoming[0]?.matchday ?? pending[0]?.matchday ?? days.at(-1) ?? null;
}

export function nextMatchday(matches, now = Date.now()) {
  const upcoming = matches
    .filter(match => ['TIMED', 'SCHEDULED'].includes(match.status)
      && Number.isFinite(Date.parse(match.utcDate))
      && Date.parse(match.utcDate) >= now)
    .sort((a, b) => Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id);
  return upcoming[0]?.matchday ?? null;
}
