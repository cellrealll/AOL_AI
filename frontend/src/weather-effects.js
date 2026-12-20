// Use the same live condition as the weather label, including WMO exceptions
// that the API groups together (for example snow and rain).
export function weatherEffects(current) {
  if (!current?.weather) return { sky: 'pending', rain: 'none', night: false };
  const { code, group } = current.weather;
  const night = current.is_day === false;
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { sky: 'snow', rain: 'none', night };
  if ([45, 48].includes(code)) return { sky: 'fog', rain: 'none', night };
  const rain = { light_rain: 'light', rain: 'moderate', heavy_rain: 'heavy', thunderstorm: 'heavy' }[group] || 'none';
  const sky = { clear: 'clear', cloudy: 'cloudy', light_rain: 'light-rain', rain: 'rain', heavy_rain: 'heavy-rain', thunderstorm: 'storm' }[group] || 'cloudy';
  return { sky, rain, night };
}
