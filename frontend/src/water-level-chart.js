export const EXAMPLE_LEVELS = [150, 156, 163, 171, 179, 186, 194];

export function validWaterLevels(values) {
  return values.length === 7 && values.every(value => String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 2000);
}

export function waterLevelPlot(readings, result) {
  const history = readings.map((level, index) => ({ hour: index - 6, level: Number(level) }));
  const forecast = (result?.predictions || []).map(point => ({ hour: point.hour, level: point.level_cm }));
  const threshold = result?.threshold_cm;
  const highest = Math.max(1, ...history.map(point => point.level), ...forecast.map(point => point.level), threshold || 0);
  const step = Math.max(10, Math.ceil(highest * 1.15 / 4 / 10) * 10);
  const maximum = step * 4;
  const x = hour => 42 + (hour + 6) / 12 * 336;
  const y = level => 174 - level / maximum * 146;
  const path = points => points.map((point, index) => `${index ? 'L' : 'M'}${x(point.hour)} ${y(point.level)}`).join(' ');
  return { history, forecast, threshold, x, y, maximum, ticks: [0, 1, 2, 3, 4].map(index => index * step), historyPath: path(history), forecastPath: forecast.length ? path([history[6], ...forecast]) : '' };
}
