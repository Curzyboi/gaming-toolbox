import test from 'node:test';
import assert from 'node:assert/strict';
import widgets from '../assets/dashboard-widgets.js';

test('shortcuts accept web addresses and reject executable or credentialed URLs', () => {
  assert.equal(widgets.safeUrl('example.com'), 'https://example.com/');
  assert.equal(widgets.safeUrl('https://example.com/path'), 'https://example.com/path');
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd', 'https://user:pass@example.com', '']) {
    assert.equal(widgets.safeUrl(url), null);
  }
});

test('weather locations require valid coordinates', () => {
  assert.equal(widgets.validPlace({ name:'City', latitude:45, longitude:-90 }), true);
  assert.equal(widgets.validPlace({ name:'City', latitude:91, longitude:0 }), false);
  assert.equal(widgets.validPlace({ name:'City', latitude:0, longitude:181 }), false);
  assert.equal(widgets.validPlace(null), false);
});

test('weather conditions describe sun, rain, snow and night', () => {
  assert.equal(widgets.weatherCondition(0, true).label, 'Sunny');
  assert.equal(widgets.weatherCondition(0, false).label, 'Clear');
  assert.equal(widgets.weatherCondition(63, true).label, 'Rain');
  assert.equal(widgets.weatherCondition(73, true).label, 'Snow');
  assert.equal(widgets.weatherCondition(85, true).label, 'Snow showers');
  assert.equal(widgets.weatherCondition(0, true).icon, 'sun');
  assert.equal(widgets.weatherCondition(0, false).icon, 'moon');
  assert.equal(widgets.weatherCondition(2, true).icon, 'partly-sunny');
  assert.equal(widgets.weatherCondition(2, false).icon, 'partly-night');
  assert.equal(widgets.weatherCondition(3, true).icon, 'cloud');
  assert.equal(widgets.weatherCondition(63, true).icon, 'rain');
  assert.equal(widgets.weatherCondition(85, true).icon, 'snow');
  assert.equal(widgets.weatherCondition(95, true).icon, 'storm');
  assert.equal(widgets.weatherCondition(45, true).icon, 'fog');
});

test('five-day forecast uses daily conditions and temperature ranges', () => {
  const days = widgets.forecastDays({
    current:{ temperature_2m:52, weather_code:3, is_day:0 },
    daily:{
      time:['2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'],
      weather_code:[3,61,73,0,2], temperature_2m_max:[60,55,42,61,63], temperature_2m_min:[40,35,28,41,43]
    }
  });
  assert.equal(days.length, 5);
  assert.equal(days[0].code, 3);
  assert.equal(days[0].high, 60);
  assert.equal(days[1].code, 61);
  assert.equal(days[1].low, 35);
  assert.equal(days[2].code, 73);
  assert.equal(days[2].high, 42);
  assert.equal(days[2].low, 28);
  assert.equal(days[4].code, 2);
  assert.equal(days[4].high, 63);
  assert.deepEqual(widgets.forecastDays({}), []);
});
