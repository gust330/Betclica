export const COMPETITION_NAMES={
 soccer_portugal_primeira_liga:'Liga Portugal',soccer_epl:'Premier League',soccer_spain_la_liga:'LaLiga',soccer_germany_bundesliga:'Bundesliga',soccer_italy_serie_a:'Serie A',soccer_france_ligue_one:'Ligue 1',soccer_netherlands_eredivisie:'Eredivisie',
 soccer_uefa_champions_league:'UEFA Champions League',soccer_uefa_europa_league:'UEFA Europa League',soccer_uefa_conference_league:'UEFA Conference League',soccer_uefa_european_championship:'UEFA Euro',soccer_fifa_world_cup:'FIFA World Cup',basketball_nba:'NBA',basketball_euroleague:'EuroLeague'
};
export const CUP_SOURCES={soccer_uefa_champions_league:'uefa.champions',soccer_uefa_europa_league:'uefa.europa',soccer_uefa_conference_league:'uefa.europa.conf',soccer_uefa_european_championship:'uefa.euro',soccer_fifa_world_cup:'fifa.world'};
export const SEASONAL_COMPETITIONS=['soccer_uefa_european_championship','soccer_fifa_world_cup'];
export const DEFAULT_COMPETITIONS=['soccer_portugal_primeira_liga','soccer_uefa_champions_league','basketball_nba'];
export const EUROPEAN_COMPETITIONS=['soccer_portugal_primeira_liga','soccer_epl','soccer_spain_la_liga','soccer_germany_bundesliga','soccer_italy_serie_a','soccer_france_ligue_one','soccer_uefa_champions_league','soccer_uefa_europa_league',...SEASONAL_COMPETITIONS,'basketball_nba'];
export const configuredCompetitions=value=>value==='europe'?[...EUROPEAN_COMPETITIONS]:value?.split(',').map(s=>s.trim());
export const canonicalCompetition=key=>key==='soccer_uefa_champs_league'?'soccer_uefa_champions_league':key;
export function competitionName(value){const name=String(value||'');return COMPETITION_NAMES[canonicalCompetition(name)]||name.replace(/_/g,' ').replace(/\b(?:uefa|nba|wnba|atp|wta)\b/gi,v=>v.toUpperCase());}
