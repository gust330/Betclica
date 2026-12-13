import { useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Football,
  Basketball,
  LayoutGrid,
  List,
  Plus,
  Search,
  Ticket,
  UsersRound,
  Trophy,
  Zap,
} from 'lucide-react';
import { fixtureDateLabel } from '../public/dates';
import { teamLogo } from '../public/team-logos';
import { competitionName } from '../public/competitions';
import { canSelectQuote, quoteNeedsRefresh, selectionLabel } from '../public/markets';
import { Badge } from './components/ui/badge';
import { Input } from './components/ui/input';
import { Button } from './components/ui/button';

function Crest({ event, side, featured }) {
  const retry = useRef(0);
  const source = teamLogo(event, side);
  const SportIcon = event.sport === 'football' ? Football : Basketball;
  return (
    <span
      key={retry.current}
      className={'team-crest' + (source ? '' : ' logo-unavailable')}
      aria-hidden="true"
    >
      {source && (
        <img
          onError={() => {
            retry.current++;
          }}
          className="team-logo"
          src={source}
          alt=""
          width="128"
          height="128"
          loading={featured ? 'eager' : 'lazy'}
          decoding="async"
        />
      )}
      <SportIcon className="icon" />
    </span>
  );
}
const dayLabel = (start) => fixtureDateLabel(start, { day: 'numeric', month: 'short' }).replace('.', '');
function Feature({ event, time }) {
  const team = (side) => (
    <span className="team-tile">
      <Crest event={event} side={side} featured />
      <small>{event[side]}</small>
    </span>
  );
  return (
    <button className={'feature-card ' + event.sport} data-action="event" data-event={event.id}>
      <span className="match-competition">{competitionName(event.league)}</span>
      <span className="feature-score">
        {team('home')}
        <span className="kickoff">
          <span>{dayLabel(event.start)}</span>
          <strong>{time(event.start)}</strong>
        </span>
        {team('away')}
      </span>
      <span className="match-link">
        Ver encontro <ArrowUpRight />
      </span>
    </button>
  );
}

function Match({ event, legs, time, odd, data, needsUpdate }) {
  const SportIcon = event.sport === 'football' ? Football : Basketball;
  return (
    <article className="match-card" data-sport={event.sport}>
      <div className="match-top">
        <span>
          <SportIcon />
          {competitionName(event.league)}
        </span>
        <span>{dayLabel(event.start)}</span>
      </div>
      <div className="match-body">
        <time className="match-hour" dateTime={new Date(event.start).toISOString()}>
          {time(event.start)}
        </time>
        <div className="match-teams">
          {['home', 'away'].map((side) => (
            <div key={side}>
              <Crest event={event} side={side} />
              <strong>{event[side]}</strong>
            </div>
          ))}
        </div>
        <div className="odds-row">
          {['home', 'draw', 'away']
            .filter((key) => Object.hasOwn(event.outcomes, key))
            .map((key) => {
              const selected = legs.some((l) => l.event === event.id && l.outcome === key);
              const stale = data.group.end <= Date.now() || !canSelectQuote(event, key);
              const value = odd(event.outcomes[key]);
              return (
                <button
                  key={key}
                  className={'odd-button' + (selected ? ' selected' : '')}
                  data-action="odd"
                  data-event={event.id}
                  data-outcome={key}
                  aria-label={
                    { home: '1', draw: 'X', away: '2' }[key] +
                    ' ' +
                    value +
                    ', ' +
                    selectionLabel(event, key) +
                    (quoteNeedsRefresh(event, key)
                      ? ', última cotação, confirmação automática antes de apostar'
                      : '')
                  }
                  aria-pressed={selected}
                  disabled={stale}
                  title={stale ? 'Apostas indisponíveis. Odds antigas ou encontro adiado' : undefined}
                >
                  <span>{{ home: '1', draw: 'X', away: '2' }[key]}</span> <strong>{value}</strong>
                </button>
              );
            })}
          <button
            className="more-markets"
            data-action="event"
            data-event={event.id}
            aria-label={'Ver ' + event.home + ' contra ' + event.away}
          >
            <Plus />
          </button>
        </div>
      </div>
      {needsUpdate(event) && (
        <Button
          variant="secondary"
          className="full match-quote-refresh"
          data-action="event"
          data-event={event.id}
        >
          Atualizar cotações
        </Button>
      )}
    </article>
  );
}

function Calendar({ days, date }) {
  const index = days.findIndex((day) => day.key === date),
    current = days[index] || days[0];
  const format = (key, options) => fixtureDateLabel(key + 'T12:00:00Z', options);
  const month = (key) => format(key, { month: 'long', year: 'numeric' });
  const title = !current
    ? 'Calendário de jogos'
    : date !== 'all' || days[0].key.slice(0, 7) === days.at(-1).key.slice(0, 7)
      ? month(current.key)
      : month(current.key) + ' – ' + month(days.at(-1).key);
  return (
    <section className="fixture-calendar" aria-label="Calendário de jogos">
      <div className="calendar-header">
        <CalendarDays />
        <div>
          <p className="calendar-title">{title}</p>
          <span>Hora de Lisboa</span>
        </div>
      </div>
      <button
        className="calendar-arrow"
        data-action="datePrevious"
        disabled={index <= 0}
        aria-label="Data anterior com jogos"
      >
        <ChevronLeft />
      </button>
      <div className="date-strip" role="group" aria-label="Filtrar jogos por data">
        <div className="date-track">
          <span className="date-indicator" aria-hidden="true" />
          <button
            className={'date-all' + (date === 'all' ? ' selected' : '')}
            data-action="date"
            data-date="all"
            aria-pressed={date === 'all'}
          >
            Todos
          </button>
          {days.map(({ key, count }) => (
            <button
              key={key}
              className={'date-day' + (date === key ? ' selected' : '')}
              data-action="date"
              data-date={key}
              aria-pressed={date === key}
              aria-label={
                format(key, { weekday: 'short' }).replace('.', '') +
                ' ' +
                key.slice(-2) +
                ' de ' +
                format(key, { month: 'long', year: 'numeric' }) +
                ', ' +
                count +
                (count === 1 ? ' jogo' : ' jogos')
              }
            >
              <span className="date-weekday">{format(key, { weekday: 'short' }).replace('.', '')}</span>{' '}
              <strong>{key.slice(-2)}</strong>
            </button>
          ))}
        </div>
      </div>
      <button
        className="calendar-arrow"
        data-action="dateNext"
        disabled={index === days.length - 1}
        aria-label="Próxima data com jogos"
      >
        <ChevronRight />
      </button>
    </section>
  );
}

export function Sports(props) {
  const { data, mode, sport, date, query, days, available, filtered, children, time, money } = props;
  const feature = available.find((e) => sport === 'all' || sport === e.sport);
  const promotion = data.promotion;
  const [cards, setCards] = useState(true);
  return (
    <div className="sports-board">
      <h1 className="sr-only">Desporto</h1>
      <div className="sport-tabs" role="group" aria-label="Desporto">
        {[
          ['all', LayoutGrid, 'Todos'],
          ['football', Football, 'Futebol'],
          ['basketball', Basketball, 'Basquetebol'],
        ].map(([id, Icon, label]) => (
          <button
            key={id}
            className={'sport-tab' + (sport === id ? ' selected' : '')}
            data-action="sport"
            data-sport={id}
            aria-pressed={sport === id}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {feature && <Feature key={feature.id} event={feature} time={time} />}
      <div className="mode-selector" role="group" aria-label="Modo de aposta">
        {[
          ['sportsbook', Ticket, 'Desportivas'],
          ['friends', UsersRound, 'Entre amigos'],
          ['pools', Trophy, 'Potes'],
        ].map(([id, Icon, label]) => (
          <button
            key={id}
            className={'mode-button' + (mode === id ? ' selected' : '')}
            data-action="mode"
            data-mode={id}
            aria-pressed={mode === id}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {mode === 'sportsbook' ? (
        <>
          <div className="section-line fixtures-heading">
            <div>
              <h2>Próximos jogos</h2>
              <Badge className="count-badge" role="status">
                {filtered.length}
              </Badge>
            </div>
            <button
              type="button"
              className="display-toggle"
              onClick={() => setCards(!cards)}
              aria-label={cards ? 'Mostrar jogos em lista' : 'Mostrar jogos em cartões'}
              title={cards ? 'Mostrar jogos em lista' : 'Mostrar jogos em cartões'}
            >
              {cards ? <List /> : <LayoutGrid />}
            </button>
            <label className="search-field">
              <Search />
              <Input
                id="search"
                type="search"
                enterKeyHint="search"
                aria-label="Pesquisar equipas ou ligas"
                placeholder="Equipa ou competição"
                defaultValue={query}
              />
            </label>
          </div>
          <Calendar days={days} date={date} />
          <div className={cards ? 'fixtures fixture-grid' : 'fixtures'}>
            {filtered.length ? (
              filtered.map((event) => <Match key={event.id} {...props} event={event} />)
            ) : (
              <div className="empty-state">
                <h3>Sem jogos por aqui</h3>
                <p>Experimenta outro desporto, data ou pesquisa.</p>
              </div>
            )}
          </div>
        </>
      ) : (
        children
      )}
      {promotion && promotion.expires > Date.now() && (
        <div className="boost-banner">
          <Zap />
          <div>
            <strong>Boost da liga</strong>
            <p>
              +{promotion.percent}% sobre o lucro · uma utilização por amigo · aposta até{' '}
              {money(promotion.cap)}
            </p>
          </div>
          <span className="offer-tag">{data.boostUsed ? 'Já utilizado' : 'Para todos'}</span>
        </div>
      )}
    </div>
  );
}
