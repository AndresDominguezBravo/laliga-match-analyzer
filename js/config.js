export const leagueSize = 20;
export const levels = [
  { min: 0, label: 'Bajo', color: '#427baf' },
  { min: 5, label: 'Moderado', color: '#008275' },
  { min: 10, label: 'Alto', color: '#b76400' },
  { min: 15, label: 'Muy alto', color: '#c53447' },
];

export const statuses = {
  SCHEDULED: 'Sin hora confirmada',
  TIMED: 'Programado',
  IN_PLAY: 'En juego',
  PAUSED: 'En pausa',
  EXTRA_TIME: 'Prórroga',
  PENALTY_SHOOTOUT: 'Penaltis',
  FINISHED: 'Finalizado',
  POSTPONED: 'Aplazado',
  SUSPENDED: 'Suspendido',
  CANCELLED: 'Cancelado',
  AWARDED: 'Adjudicado',
};

export const staleHours = 36;
export const timeZone = 'Europe/Madrid';