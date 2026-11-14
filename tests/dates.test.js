import test from 'node:test';import assert from 'node:assert/strict';
import {fixtureDateKey,fixtureDateLabel} from '../public/dates.js';
test('fixture dates and filters use Lisbon across device zones, midnight and DST',()=>{
 const previous=process.env.TZ;
 try{for(const zone of ['America/New_York','Pacific/Kiritimati','Asia/Tokyo','Europe/Lisbon']){process.env.TZ=zone;
  assert.equal(fixtureDateKey(Date.parse('2026-11-16T00:30:00Z')),'2026-11-16');
  assert.equal(fixtureDateKey(Date.parse('2026-07-01T23:30:00Z')),'2026-07-02');
  assert.equal(fixtureDateKey(Date.parse('2026-10-25T00:30:00Z')),'2026-10-25');
  assert(fixtureDateLabel('2026-11-16T12:00:00Z',{day:'numeric',month:'long'}).includes('16'));
 }}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
