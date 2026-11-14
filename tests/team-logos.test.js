import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {teamLogo} from '../public/team-logos.js';
import {TEAM_LOGOS} from '../public/team-logo-data.js';
import {createDemo} from '../src/engine.js';

test('every demonstrated team game resolves both real crests without confusing sports',()=>{
  for(const event of createDemo().events){
    for(const side of ['home','away']){
      if(event.sport==='tennis')assert.equal(teamLogo(event,side),null,'Individual players do not have team crests');
      else assert(teamLogo(event,side),`${event[side]} needs a verified crest`);
    }
  }
  assert.equal(teamLogo({sport:'football',home:'Real Madrid'},'home'),'/assets/teams/football-86.webp');
  assert.equal(teamLogo({sport:'basketball',home:'Real Madrid'},'home'),'/assets/teams/basketball-125611.webp');
});
test('stable provider identities and actual provider name variants resolve the right club',()=>{
  assert.equal(teamLogo({sport:'football',home:'Different provider label',providerHomeId:'espn.soccer:437'},'home'),'/assets/teams/football-437.webp');
  assert.equal(teamLogo({sport:'football',away:'SL Benfica'},'away'),'/assets/teams/football-1929.webp');
  assert.equal(teamLogo({sport:'football',home:'SC Braga'},'home'),'/assets/teams/football-2994.webp');
  assert.equal(teamLogo({sport:'basketball',home:'LA Lakers'},'home'),'/assets/teams/basketball-13.webp');
  assert.equal(teamLogo({sport:'basketball',home:'Olympiacos'},'home'),'/assets/teams/basketball-125614.webp');
});
test('unknown, ambiguous and mismatched identities never fabricate a crest',()=>{
  assert.equal(teamLogo({sport:'football',home:'Unknown FC'},'home'),null);
  assert.equal(teamLogo({sport:'basketball',home:'Los Angeles'},'home'),null);
  assert.equal(teamLogo({sport:'football',home:'Unknown FC',providerHomeId:'espn.basketball:13'},'home'),null);
  assert.equal(teamLogo({sport:'football',home:'<script>alert(1)</script>'},'home'),null);
  assert.equal(teamLogo({sport:'tennis',home:'Real Madrid'},'home'),null);
  assert.equal(teamLogo({sport:'football',home:'FC Porto'},'invalid'),null);
});
test('club names match accents, punctuation and legacy stored labels',()=>{
  assert.equal(teamLogo({sport:'football',home:'S.L. BENFICA'},'home'),'/assets/teams/football-1929.webp');
  assert.equal(teamLogo({sport:'football',home:'Vitória SC'},'home'),'/assets/teams/football-5309.webp');
  assert.equal(teamLogo({sport:'football',home:'Sporting Clube de Portugal'},'home'),'/assets/teams/football-2250.webp');
});
test('all supported league catalogues have local decodable-format assets and source provenance',()=>{
  const leagues=new Set(),identities=new Set();
  for(const team of TEAM_LOGOS){
    const identity=team.sport+':'+team.id;
    assert(!identities.has(identity),'Duplicate team identity');identities.add(identity);
    team.leagues.forEach(league=>leagues.add(league));
    assert(/^\/assets\/teams\/(football|basketball)-\d+\.webp$/.test(team.asset));
    assert(team.source.startsWith('https://'),'Retain the actual source');
    const bytes=readFileSync(new URL('../public'+team.asset,import.meta.url));
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  }
  for(const league of ['por.1','eng.1','esp.1','ger.1','ita.1','fra.1','ned.1','uefa.champions','uefa.europa','uefa.europa.conf','nba','euroleague'])assert(leagues.has(league),league);
});
