import { loadData } from './data-service.js';
import { currentDay, nextMatchday, matchdays, analyze, filterMatches } from './match-analyzer.js';
import { levels, leagueSize, statuses, timeZone, staleHours } from './config.js';

const byId = id => document.getElementById(id);
const day = byId('day');
const format = options => new Intl.DateTimeFormat('es-ES', { timeZone, ...options });
const fullDate = format({ dateStyle: 'medium', timeStyle: 'short' });
const shortDate = format({ weekday: 'short', day: 'numeric', month: 'short' });
const hour = format({ timeStyle: 'short' });

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function club(team, id, side) {
  const name = team?.name ?? 'Equipo ' + id;
  const box = el('div', null, 'club ' + side);
  const badge = el('span', name.slice(0, 2).toUpperCase(), 'badge');
  badge.setAttribute('aria-hidden', 'true');
  if (team?.crest) {
    const img = el('img');
    img.alt = '';
    img.addEventListener('error', () => img.replaceWith(badge));
    img.src = team.crest;
    box.append(img);
  } else {
    box.append(badge);
  }
  box.append(el('span', name));
  if (side !== 'table') box.append(el('small', team ? team.position + '.º' : '—'));
  return box;
}

function matchRow(m) {
  const row = el('article');
  const date = m.utcDate && new Date(m.utcDate);
  let when = 'Fecha pendiente';
  if (date && m.status !== 'CANCELLED') {
    when = shortDate.format(date);
    if (m.status !== 'SCHEDULED') when += ' · ' + hour.format(date);
    if (m.status === 'POSTPONED') when = 'Fecha de referencia · ' + when;
  }
  if (m.status === 'CANCELLED') when = 'Sin disputa';
  const info = el('div', when, 'info');
  info.append(el('small', statuses[m.status]));
  const score = el('strong', m.score ? m.score.home + ' – ' + m.score.away : 'vs', 'score');
  const gap = el('div', null, 'gap');
  if (m.difference === null) {
    gap.textContent = 'No evaluable';
  } else {
    gap.style.setProperty('--tone', m.level.color);
    const bar = el('div', null, 'track');
    const fill = el('div');
    fill.style.width = m.imbalance + '%';
    bar.append(fill);
    gap.append(el('strong', m.difference + (m.difference === 1 ? ' puesto' : ' puestos')),
      el('small', m.level.label + ' · ' + Math.round(m.imbalance) + '/100'), bar);
  }
  row.append(info, club(m.home, m.homeId, 'home'), score, club(m.away, m.awayId, 'away'), gap);
  return row;
}

function renderTable(teams) {
  byId('emptyTable').hidden = teams.length > 0;
  for (const t of teams) {
    const row = el('tr');
    const name = el('th');
    name.scope = 'row';
    name.append(club(t, t.id, 'table'));
    row.append(el('td', t.position), name, el('td', t.playedGames),
      el('td', (t.goalDifference > 0 ? '+' : '') + t.goalDifference), el('td', t.points));
    byId('rows').append(row);
  }
}

function start({ table, calendar }) {
  const { teams, updatedAt, demo, season } = table;
  const { matches, currentMatchday } = calendar;
  const days = matchdays(matches);
  const initial = currentDay(matches, currentMatchday);
  const upcomingDay = nextMatchday(matches);
  const all = analyze(teams, matches);
  const date = new Date(updatedAt);
  const sync = (demo ? 'Muestra del ' : 'Sincronizado el ') + fullDate.format(date);
  if (demo || Date.now() - date > staleHours * 3600000) {
    byId('notice').hidden = false;
    byId('notice').textContent = demo
      ? 'Demostración con equipos, fechas y resultados ficticios. La primera sincronización cargará los datos reales.'
      : 'Datos desactualizados. Han pasado más de ' + staleHours + ' horas desde la última sincronización.';
  }
  renderTable(teams);
  for (const d of days) day.add(new Option('Jornada ' + d, d));
  day.disabled = !days.length;
  byId('nextMatch').disabled = upcomingDay === null;
  for (let i = 1; i <= teams.length; i++) {
    if (i < teams.length) byId('gap').add(new Option(i + ' o más', i));
    byId('best').add(new Option('Hasta el ' + i + '.º', i));
    byId('worst').add(new Option('Desde el ' + i + '.º', i));
  }
  for (const key of new Set(matches.map(m => m.status))) {
    byId('status').add(new Option(statuses[key], key));
  }
  levels.forEach(({ min, label, color }, i) => {
    const item = el('span', label + ' ' + min + '–' + ((levels[i + 1]?.min ?? leagueSize) - 1));
    item.style.setProperty('--tone', color);
    byId('legend').append(item);
  });

  function render() {
    const selected = day.value ? ' · Jornada ' + day.value : '';
    byId('sync').textContent = 'Temporada ' + season + selected + ' · ' + sync;
    byId('prev').disabled = day.selectedIndex <= 0;
    byId('next').disabled = day.selectedIndex >= days.length - 1;
    const visible = filterMatches(all, {
      day: Number(day.value), minGap: Number(byId('gap').value) || null,
      status: byId('status').value, bestMax: Number(byId('best').value),
      worstMin: Number(byId('worst').value),
    });
    byId('count').textContent = visible.length + (visible.length === 1 ? ' partido' : ' partidos');
    byId('list').replaceChildren(...visible.map(matchRow));
    if (!visible.length) byId('list').append(el('p', days.length
      ? 'Ningún partido coincide con los filtros.' : 'No hay encuentros disponibles.', 'empty'));
  }
  function goToCurrent() {
    day.value = initial ?? '';
    render();
  }
  function goToNextMatch() {
    if (upcomingDay !== null) {
      day.value = upcomingDay;
      render();
    }
  }
  byId('prev').onclick = () => { day.selectedIndex--; render(); };
  byId('next').onclick = () => { day.selectedIndex++; render(); };
  byId('nextMatch').onclick = goToNextMatch;
  day.onchange = render;
  byId('filters').onchange = render;
  byId('filters').onreset = event => {
    event.preventDefault();
    for (const select of event.currentTarget.querySelectorAll('select')) select.value = '';
    goToCurrent();
  };
  function showTable(show) {
    byId('games').hidden = show;
    byId('ranking').hidden = !show;
    byId('gamesTab').setAttribute('aria-pressed', String(!show));
    byId('tableTab').setAttribute('aria-pressed', String(show));
  }
  byId('gamesTab').onclick = () => showTable(false);
  byId('tableTab').onclick = () => showTable(true);
  goToCurrent();
  byId('loading').hidden = true;
  byId('content').hidden = false;
}

loadData().then(start).catch(() => {
  byId('loading').textContent = 'No se pudieron leer los datos. Comprueba la conexión y vuelve a cargar la página.';
  const retry = el('button', 'Reintentar', 'link');
  retry.onclick = () => location.reload();
  byId('loading').append(' ', retry);
});
