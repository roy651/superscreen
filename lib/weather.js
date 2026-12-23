import { HOME, TZ, UNITS } from './config.js';

// WMO weather codes → icon name + words.
export function describe(code, isDay = 1) {
  if (code === 0) return { icon: isDay ? 'sun' : 'moon', text: 'בהיר' };
  if (code <= 2) return { icon: isDay ? 'partly' : 'moon', text: 'מעונן חלקית' };
  if (code === 3) return { icon: 'cloud', text: 'מעונן' };
  if (code <= 48) return { icon: 'fog', text: 'ערפל' };
  if (code <= 57) return { icon: 'rain', text: 'טפטוף' };
  if (code <= 67) return { icon: 'rain', text: 'גשם' };
  if (code <= 77) return { icon: 'snow', text: 'שלג' };
  if (code <= 82) return { icon: 'rain', text: 'ממטרים' };
  if (code <= 86) return { icon: 'snow', text: 'ממטרי שלג' };
  return { icon: 'storm', text: 'סופות רעמים' };
}

const hourLabel = (iso) => `${+iso.slice(11, 13)}:00`;

// A plain-Hebrew line for the next 12 hours.
function advice(hours, now, kids) {
  const rainy = hours.find((h) => h.pop >= 50);
  if (rainy) {
    return rainy === hours[0]
      ? 'יורד גשם. מגפיים ומטרייה.'
      : `צפוי גשם בסביבות ${rainy.label}. כדאי לקחת מעיל גשם.`;
  }
  const maybe = hours.find((h) => h.pop >= 30);
  if (maybe) return maybe === hours[0] ? 'ייתכן גשם ממש עכשיו.' : `ייתכן גשם בסביבות ${maybe.label}.`;
  const temps = hours.map((h) => (UNITS === 'celsius' ? h.t * 9 / 5 + 32 : h.t)); // thresholds below are °F
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  if (hi >= 85) return 'יום חם. קרם הגנה ובקבוקי מים.';
  if (lo <= 45) return `קריר. מעיל חם ${kids.length ? kids.map((k) => `ל${k}`).join(' ו') : 'לכולם'}.`;
  if (hi - lo >= 15) return 'הפרשי טמפרטורה גדולים היום. כדאי להתלבש בשכבות.';
  if (now.icon === 'fog') return 'ערפל כרגע, אמור להתפזר.';
  return 'יבש כל היום.';
}

export async function loadWeather(kids = []) {
  const q = new URLSearchParams({
    latitude: HOME.lat, longitude: HOME.lon, timezone: TZ,
    temperature_unit: UNITS, wind_speed_unit: UNITS === 'celsius' ? 'kmh' : 'mph', forecast_days: '7',
    current: 'temperature_2m,apparent_temperature,weather_code,is_day,relative_humidity_2m,wind_speed_10m,wind_gusts_10m',
    hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`weather HTTP ${res.status}`);
  const w = await res.json();
  const nowIdx = Math.max(0, w.hourly.time.findIndex((t) => t >= w.current.time.slice(0, 13)));
  const hours = w.hourly.time.slice(nowIdx, nowIdx + 24).map((t, i) => ({
    label: i === 0 ? 'עכשיו' : hourLabel(t),
    t: Math.round(w.hourly.temperature_2m[nowIdx + i]),
    pop: w.hourly.precipitation_probability[nowIdx + i] ?? 0,
    ...describe(w.hourly.weather_code[nowIdx + i], w.hourly.is_day[nowIdx + i]),
  }));
  const now = { t: Math.round(w.current.temperature_2m), feels: Math.round(w.current.apparent_temperature), ...describe(w.current.weather_code, w.current.is_day) };
  return {
    now,
    hi: Math.round(w.daily.temperature_2m_max[0]),
    lo: Math.round(w.daily.temperature_2m_min[0]),
    sunrise: w.daily.sunrise[0], sunset: w.daily.sunset[0], sunriseNext: w.daily.sunrise[1],
    advice: advice(hours.slice(0, 12), now, kids),
    hours: hours.slice(0, 8),
    // Shown when the weather is tapped: the next 24 hours in steps of two, each with the higher rain chance of its pair.
    more: {
      humidity: Math.round(w.current.relative_humidity_2m), wind: Math.round(w.current.wind_speed_10m), gusts: Math.round(w.current.wind_gusts_10m),
      windUnit: UNITS === 'celsius' ? 'קמ״ש' : 'מייל לשעה', uv: Math.round(w.daily.uv_index_max[0] ?? 0),
      hours: hours.filter((_, i) => i % 2 === 0).map((h, i) => ({ ...h, pop: Math.max(h.pop, hours[i * 2 + 1]?.pop ?? 0) })),
    },
    days: w.daily.time.map((d, i) => ({
      date: d, hi: Math.round(w.daily.temperature_2m_max[i]), lo: Math.round(w.daily.temperature_2m_min[i]),
      pop: w.daily.precipitation_probability_max[i] ?? 0,
      rain: Math.round(w.daily.precipitation_sum[i] ?? 0), wind: Math.round(w.daily.wind_speed_10m_max[i] ?? 0), ...describe(w.daily.weather_code[i]),
    })),
  };
}
