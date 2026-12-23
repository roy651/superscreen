import { test } from 'node:test';
import assert from 'node:assert/strict';
const { loadWeather } = await import('../lib/weather.js');

test('details cover 24 hours in pairs and a week, and the tip still looks 12 hours ahead', async () => {
  const time = Array.from({ length: 168 }, (_, i) => new Date(Date.UTC(2027, 0, 5, i)).toISOString().slice(0, 16));
  const all = (n, v) => Array(n).fill(v);
  const pop = all(168, 0); pop[10 + 13] = 80; // rain 13 hours from now
  const reply = {
    current: { time: '2027-01-05T10:15', temperature_2m: 18.4, apparent_temperature: 17, weather_code: 0, is_day: 1, relative_humidity_2m: 58, wind_speed_10m: 11.6, wind_gusts_10m: 24 },
    hourly: { time, temperature_2m: all(168, 18), precipitation_probability: pop, weather_code: all(168, 0), is_day: all(168, 1) },
    daily: { time: time.filter((t) => t.endsWith('T00:00')).map((t) => t.slice(0, 10)), weather_code: all(7, 61), temperature_2m_max: all(7, 22), temperature_2m_min: all(7, 11), precipitation_probability_max: all(7, 80), precipitation_sum: all(7, 6.2), wind_speed_10m_max: all(7, 20), uv_index_max: all(7, 3.6), sunrise: all(7, '2027-01-05T06:40'), sunset: all(7, '2027-01-05T16:50') },
  };
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(reply));
  try {
    const w = await loadWeather();
    assert.equal(w.hours.length, 8);
    assert.equal(w.more.hours.length, 12);
    assert.deepEqual(w.more.hours.slice(0, 2).map((h) => h.label), ['עכשיו', '12:00']);
    assert.equal(w.more.hours[6].pop, 80);
    assert.doesNotMatch(w.advice, /גשם/);
    assert.deepEqual([w.more.humidity, w.more.wind, w.more.uv, w.days[1].rain, w.days[1].wind], [58, 12, 4, 6, 20]);
  } finally { globalThis.fetch = real; }
});
