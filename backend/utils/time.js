function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function overlaps(s1, e1, s2, e2) {
  return s1 < e2 && e1 > s2;
}

// Splits the college day into 1-hour periods, skipping the breaks.
function computePeriods(settings) {
  const start = toMin(settings.startTime);
  const end = toMin(settings.endTime);
  const breaks = [
    { label: 'Short Break', start: toMin(settings.shortBreak.start), end: toMin(settings.shortBreak.end) },
    { label: 'Lunch',       start: toMin(settings.lunchBreak.start), end: toMin(settings.lunchBreak.end) }
  ].filter(b => b.end > b.start).sort((a, b) => a.start - b.start);

  const periods = [];
  let cur = start;
  let guard = 0;
  while (cur + 60 <= end && guard < 100) {
    guard++;
    const hit = breaks.find(b => overlaps(cur, cur + 60, b.start, b.end));
    if (hit) { cur = hit.end; continue; }
    periods.push({ start: cur, end: cur + 60 });
    cur += 60;
  }
  return { periods };
}

module.exports = { toMin, computePeriods };