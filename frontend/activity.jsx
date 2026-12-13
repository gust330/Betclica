import { useState } from 'react';
import { ArrowUpRight, Check, Clock3, Dices, Plus, Send, Swords, Ticket, Trophy, Wallet } from 'lucide-react';
import { Button } from './components/ui/button';
import { Person, Switch } from './community';
import { payoutCents } from '../public/money.js';
import { Rounds } from './casino';

const statuses = { pending: 'Em aberto', won: 'Ganha', lost: 'Perdida', void: 'Devolvida' };
const date = (t) =>
  new Date(t).toLocaleString('pt-PT', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  });

export function TicketCard({ bet: b, money, odd, archived }) {
  const pending = b.status === 'pending';
  return (
    <article className="bet-receipt paper" data-status={b.status}>
      <header>
        <span>
          <Ticket />
          {b.legs.length === 1 ? 'Simples' : 'Múltipla · ' + b.legs.length}
        </span>
        <time>{date(b.at)}</time>
        <strong>{statuses[b.status] || b.status}</strong>
      </header>
      {b.legs.map((l) => (
        <div key={l.event} className="pick-line">
          <span>
            <strong>{l.selection}</strong>
            <small>{l.label}</small>
            {l.deadline && <small>Prazo de resultado · {date(l.deadline)}</small>}
          </span>
          <b>{odd(l.odds)}</b>
        </div>
      ))}
      <footer>
        <span>
          Entrada<strong>{money(b.stake)}</strong>
        </span>
        <span>
          {pending ? 'Retorno potencial' : 'Retorno'}
          <strong>
            {money(
              pending
                ? payoutCents(
                    b.stake,
                    b.legs.map((l) => l.odds),
                    b.boostPercent ?? b.boost,
                  )
                : b.payout || 0,
            )}
          </strong>
        </span>
        {!archived && (
          <button
            data-action="share"
            aria-label="Partilhar na conversa"
            title="Partilhar na conversa"
            data-id={b.id}
          >
            <Send />
          </button>
        )}
      </footer>
    </article>
  );
}

export function Challenge({ archived, record: c, data, user, money, pickName, locked }) {
  const active = ['open', 'matched'].includes(c.status),
    mine = c.user === data.user || c.opponent === data.user;
  const payout = c.status === 'void' ? c.stake : c.winner === data.user ? c.stake * 2 : 0;
  const status =
    c.status === 'open'
      ? 'À espera de rival'
      : c.status === 'matched'
        ? 'Aceite'
        : c.status === 'void'
          ? c.cancelled
            ? 'Cancelado'
            : c.expired
              ? 'Expirado'
              : 'Entrada devolvida'
          : 'Liquidado';
  return (
    <article className="duel challenge-card" data-status={c.status}>
      <header>
        <strong>{c.label}</strong>
        <span>{status}</span>
      </header>
      <div className="duel-players">
        {[c.user, c.opponent].map((id, i) => (
          <div key={i}>
            {id ? <Person user={user(id)} /> : <span className="open-place">?</span>}
            <strong>{id ? user(id).name : 'Lugar livre'}</strong>
            <small>{pickName(c.event, i ? (c.outcome === 'home' ? 'away' : 'home') : c.outcome)}</small>
          </div>
        ))}
        <span>
          Pote total<b>{money(2 * c.stake)}</b>
        </span>
      </div>
      {!active ? (
        <p className="settlement-result">
          {c.winner ? 'Ganhou ' + user(c.winner).name : 'Entradas devolvidas.'}
          {mine && ' · Recebeste ' + money(payout)}
        </p>
      ) : archived || c.status !== 'open' ? (
        <p>Entradas reservadas</p>
      ) : c.user === data.user ? (
        <Button variant="secondary" className="full" data-action="cancelChallenge" data-id={c.id}>
          Cancelar desafio
        </Button>
      ) : (
        <Button className="full" data-action="accept" data-id={c.id} disabled={locked(c.event)}>
          Aceitar por {money(c.stake)} <ArrowUpRight />
        </Button>
      )}
    </article>
  );
}
export function Pool({ archived, record: p, data, user, money, pickName, eventName, locked }) {
  const mine = p.entries.find((x) => x.user === data.user),
    closed = p.status !== 'open',
    started = p.events.some((id) => (data.events.find((e) => e.id === id)?.start || 0) <= Date.now());
  const payout = (en) => money(p.status === 'void' ? en.stake : p.payments?.[en.user] || 0);
  return (
    <article className="pool-card pot" data-status={p.status}>
      <header>
        <span>
          <Trophy />{' '}
          {closed
            ? p.status === 'void'
              ? 'Entradas devolvidas'
              : 'Liquidado'
            : started
              ? 'A aguardar resultados'
              : p.format === 'match'
                ? 'Um jogo'
                : 'Jornada'}
        </span>
        <b>{money(p.entries.reduce((n, en) => n + en.stake, 0))}</b>
      </header>
      <h3>{p.title}</h3>
      <p>{p.events.map(eventName).join(' · ')}</p>
      <div className="participants">
        <div className="faces">
          {p.entries.slice(0, 4).map((en) => (
            <Person key={en.user} user={user(en.user)} />
          ))}
        </div>
        {p.entries.length} {p.entries.length === 1 ? 'participante' : 'participantes'}
        {mine ? (
          <span>
            <Check /> Já participas
          </span>
        ) : (
          !archived &&
          !closed &&
          !started && (
            <Button data-action="enterPool" data-id={p.id} disabled={p.events.some(locked)}>
              Participar <ArrowUpRight />
            </Button>
          )
        )}
      </div>
      {closed && mine && (
        <p className="settlement-result">
          Recebeste {payout(mine)} · Entrada de {money(mine.stake)}
        </p>
      )}
      <details>
        <summary>Participantes e palpites</summary>
        {p.entries.map((en) => (
          <div className="pool-entry" key={en.user}>
            <strong>
              {user(en.user).name}
              {en.user === data.user ? ' · Tu' : ''}
            </strong>
            <span>
              {money(en.stake)}
              {closed && ' · Retorno ' + payout(en)}
            </span>
            {en.picksHidden ? (
              <p>Palpites ocultos até ao início do primeiro jogo.</p>
            ) : (
              <ul>
                {en.picks.map((pick) => (
                  <li key={pick.event}>
                    {eventName(pick.event)} · <b>{pickName(pick.event, pick.outcome)}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {!p.entries.length && <p>Ainda sem participantes.</p>}
      </details>
    </article>
  );
}

export function Social(props) {
  const { activity, mode } = props;
  const duel = mode === 'friends',
    Icon = duel ? Swords : Trophy,
    Card = duel ? Challenge : Pool,
    kind = duel ? 'challenges' : 'pools';
  const rows = activity[kind];
  return (
    <section className="social-room">
      <div className="table-title">
        <h2>
          <Icon />
          {duel ? 'Desafios' : 'Potes'}
        </h2>
        <Button
          variant="secondary"
          data-action={duel ? 'newChallenge' : 'newPool'}
          disabled={!activity.create}
        >
          <Plus />
          {duel ? 'Criar desafio' : 'Criar pote'}
        </Button>
      </div>
      <p className="room-note">
        {duel
          ? 'Cada amigo entra com o mesmo valor. Quem ganha leva o pote. Se empatarem, recebem a entrada de volta.'
          : 'Um jogo ou uma jornada inteira. Os palpites certos dividem o prémio.'}
      </p>
      {!activity.create && (
        <p className="room-note">É preciso uma época ativa e pelo menos um jogo por começar.</p>
      )}
      {rows.map((record) => (
        <Card key={record.id} {...props} record={record} />
      ))}
      {!rows.length && (
        <div className="empty-room">
          <Icon />
          <h3>{duel ? 'Ainda ninguém desafiou a liga.' : 'Ainda não há potes nesta época.'}</h3>
        </div>
      )}
      {activity.more(kind) && (
        <Button variant="secondary" className="full" data-action="olderActivity" data-type={kind}>
          Carregar histórico anterior
        </Button>
      )}
    </section>
  );
}

export function Activity(props) {
  const { data, activity, money, signedMoney } = props;
  const [category, setCategory] = useState('all');
  const [filter, setFilter] = useState('all');
  const show = (id) => category === 'all' || category === id;
  const bets = activity.bets.filter(
    (b) => filter === 'all' || (b.status === 'pending') === (filter === 'open'),
  );
  return (
    <section className="my-history">
      <header className="room-heading">
        <h1>As tuas apostas</h1>
        <Button variant="secondary" data-action="wallet">
          <Wallet />
          Carteira
        </Button>
      </header>
      <div className="balance-banner">
        <div>
          <small>Lucro da época</small>
          <strong>{signedMoney(data.me.profit)}</strong>
        </div>
        <div>
          <small>Em jogo</small>
          <strong>{money(data.me.reserved)}</strong>
        </div>
        <div>
          <small>Disponível</small>
          <strong>{money(data.me.cash)}</strong>
        </div>
      </div>
      <Switch
        label="Tipo de aposta"
        options={[
          ['all', 'Tudo'],
          ['sports', 'Desporto'],
          ['friends', 'Desafios'],
          ['pools', 'Potes'],
          ['casino', 'Casino'],
        ]}
        value={category}
        change={setCategory}
      />
      {show('sports') && (
        <section>
          <div className="table-title">
            <h2>
              <Ticket /> Boletins
            </h2>
            <select aria-label="Estado do boletim" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">Todos</option>
              <option value="open">Em aberto</option>
              <option value="closed">Fechados</option>
            </select>
          </div>
          <div className="paper-list">
            {bets.map((b) => (
              <TicketCard key={b.id} bet={b} {...props} />
            ))}
          </div>
          {!bets.length && (
            <div className="empty-room">
              <Clock3 />
              <h3>{filter === 'all' ? 'Ainda não tens boletins' : 'Sem boletins neste estado'}</h3>
              <Button variant="link" data-action="nav" data-view="games" data-sports="true">
                Escolher jogos <ArrowUpRight />
              </Button>
            </div>
          )}
          {activity.more('bets') && (
            <Button variant="secondary" className="full" data-action="olderActivity" data-type="bets">
              Carregar histórico anterior
            </Button>
          )}
        </section>
      )}
      {show('friends') && <Social {...props} mode="friends" />}
      {show('pools') && <Social {...props} mode="pools" />}
      {show('casino') && (
        <>
          <div className="table-title">
            <h2>
              <Dices /> Rondas de Casino
            </h2>
          </div>
          <Rounds rounds={data.casino?.rounds} money={money} />
        </>
      )}
    </section>
  );
}
