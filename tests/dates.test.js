import test from 'node:test';import assert from 'node:assert/strict';
import {fixtureDateKey,fixtureDateLabel,chronologicalFixtures,fixtureDays} from '../public/dates.js';
test('fixture dates and filters use Lisbon across device zones, midnight and DST',()=>{
 const previous=process.env.TZ;
 try{for(const zone of ['America/New_York','Pacific/Kiritimati','Asia/Tokyo','Europe/Lisbon']){process.env.TZ=zone;
  assert.equal(fixtureDateKey(Date.parse('2026-11-16T00:30:00Z')),'2026-11-16');
  assert.equal(fixtureDateKey(Date.parse('2026-07-01T23:30:00Z')),'2026-07-02');
  assert.equal(fixtureDateKey(Date.parse('2026-10-25T00:30:00Z')),'2026-10-25');
  assert(fixtureDateLabel('2026-11-16T12:00:00Z',{day:'numeric',month:'long'}).includes('16'));
 }}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test('unsorted feeds produce chronological fixtures and unique Lisbon days across months and years',()=>{
 const events=[
  {id:'last',start:Date.parse('2027-01-01T18:00:00Z')},
  {id:'midnight',start:Date.parse('2026-07-01T23:30:00Z')},
  {id:'earliest',start:Date.parse('2026-06-30T18:00:00Z')},
  {id:'same-day',start:Date.parse('2026-07-02T12:00:00Z')},
  {id:'year-end',start:Date.parse('2026-12-31T18:00:00Z')}
 ];
 assert.deepEqual(chronologicalFixtures(events).map(e=>e.id),['earliest','midnight','same-day','year-end','last']);
 assert.equal(events[0].id,'last','Sorting must not mutate server state');
 assert.deepEqual(fixtureDays(events),[{key:'2026-06-30',count:1},{key:'2026-07-02',count:2},{key:'2026-12-31',count:1},{key:'2027-01-01',count:1}]);
 assert.deepEqual(fixtureDays([]),[]);
});
