import { useState, useRef, useLayoutEffect, Fragment } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Crown,
  History,
  Reply,
  Send,
  Ticket,
  UsersRound,
  X,
  UserPlus,
} from 'lucide-react';
import { Avatar, AvatarFallback } from './components/ui/avatar';
import { Button } from './components/ui/button';
import { payoutCents } from '../public/money.js';

export function Person({ user }) {
  return (
    <Avatar className={user.color} aria-hidden="true">
      <AvatarFallback>{user.initials}</AvatarFallback>
    </Avatar>
  );
}
export function Switch({ label, options, value, change }) {
  return (
    <div className="view-switch" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => change(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

const modes = [
  ['all', 'Geral'],
  ['sportsbook', 'Desporto'],
  ['friends', 'Desafios'],
  ['pools', 'Potes'],
  ['casino', 'Casino'],
];
export function League({ data, signedMoney, money }) {
  const { group, ranking } = data;
  const [mode, setMode] = useState('all');
  const profit = (u) => (mode === 'all' ? u.profit : (u.byMode?.[mode] ?? 0));
  const rows = mode === 'all' ? ranking : [...ranking].sort((a, b) => profit(b) - profit(a));
  const position = rows.findIndex((u) => u.id === data.user) + 1;
  return (
    <section className="standings">
      <header className="room-heading">
        <h1>Classificação</h1>
        <Button variant="secondary" data-action="rules">
          <BookOpen /> Regras
        </Button>
      </header>
      <div className="winners">
        <header>
          <span>Época {group.season || 1} · Geral</span>
          <button data-action="history">
            <History /> Épocas anteriores
          </button>
        </header>
        <div className="podium-stage">
          {ranking.slice(0, 3).map((u, i) => (
            <button key={u.id} data-action="member" data-user={u.id} className={'medallist place-' + (i + 1)}>
              {i === 0 && <Crown />}
              <Person user={u} />
              <strong>{u.name}</strong>
              <span>{signedMoney(u.profit)}</span>
              <b>{i + 1}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="table-title">
        <h2>Lucro por modo</h2>
        <span aria-live="polite">{position > 0 ? position + 'º de ' + rows.length : ''}</span>
      </div>
      <Switch label="Comparar por modo de jogo" value={mode} change={setMode} options={modes} />
      <div className="ranking-list">
        {rows.map((u, i) => (
          <button
            key={u.id}
            data-action="member"
            data-user={u.id}
            className={'placing ranking-row' + (u.id === data.user ? ' self is-you' : '')}
          >
            <b>{i + 1}</b>
            <Person user={u} />
            <span>
              <strong>
                {u.name}
                {u.id === data.user ? ' · Tu' : ''}
              </strong>
              <small>{u.title || (u.id === group.host ? 'Anfitrião' : 'Membro da liga')}</small>
            </span>
            <span className="ranking-profit">
              <strong className={profit(u) >= 0 ? 'positive' : 'negative'}>{signedMoney(profit(u))}</strong>
              <small>{money(u.cash + u.reserved)} em património</small>
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <p className="room-note">
        A classificação geral soma todos os modos. As entradas reservadas contam para o património. Os
        resgates ficam fora do lucro.
      </p>
    </section>
  );
}

const stamp = new Intl.DateTimeFormat('pt-PT', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Lisbon',
});
export function Chat({ data, conversation, user, time, money, odd }) {
  const { messages, receipts, more, reply, replyMessage } = conversation;
  const feed = useRef(null);
  const [tickets, setTickets] = useState(false);
  const [away, setAway] = useState(false);
  const visible = tickets ? messages.filter((m) => receipts.has(m.receipt)) : messages;
  const bottom = () => {
    const el = feed.current;
    el.scrollTop = el.scrollHeight;
    setAway(false);
  };
  useLayoutEffect(bottom, [tickets]);
  const today = stamp.format(new Date());
  return (
    <section className="club-chat">
      <header className="room-heading">
        <div>
          <h1>Conversa</h1>
          <p>
            {data.group.members.length} {data.group.members.length === 1 ? 'membro' : 'membros'} ·{' '}
            {data.group.demo ? 'Demonstração' : 'Grupo privado'}
          </p>
        </div>
        {data.group.host === data.user ? (
          <Button variant="secondary" data-action="invite">
            <UserPlus /> Convidar
          </Button>
        ) : (
          <Button variant="secondary" data-action="groups">
            <UsersRound /> Ligas
          </Button>
        )}
      </header>
      <div className="thread">
        <div className="thread-head">
          <Switch
            label="Mostrar mensagens"
            options={[
              [false, 'Todas'],
              [true, 'Boletins'],
            ]}
            value={tickets}
            change={setTickets}
          />
          <div className="faces" aria-hidden="true">
            {data.ranking.slice(0, 4).map((u) => (
              <Person key={u.id} user={u} />
            ))}
          </div>
        </div>
        <div
          className="messages"
          ref={feed}
          onScroll={(e) => {
            const el = e.currentTarget;
            setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 120);
          }}
        >
          {more && (
            <Button variant="secondary" className="full" data-action="olderMessages">
              Carregar mensagens anteriores
            </Button>
          )}
          {!visible.length && (
            <div className="empty-room">
              <UsersRound />
              <h2>{tickets ? 'Sem boletins partilhados' : 'Quem dá o pontapé de saída?'}</h2>
              <p>
                {tickets
                  ? 'Os boletins partilhados na conversa aparecem aqui.'
                  : 'Envia a primeira mensagem ao grupo.'}
              </p>
            </div>
          )}
          {visible.map((m, i) => {
            const member = user(m.user),
              receipt = receipts.get(m.receipt),
              isMe = m.user === data.user,
              day = stamp.format(m.at),
              prev = visible[i - 1];
            return (
              <Fragment key={m.id}>
                {(!prev || day !== stamp.format(prev.at)) && (
                  <div className="day-break">{day === today ? 'Hoje' : day}</div>
                )}
                <article className={'message post' + (isMe ? ' own' : '')}>
                  <Person user={member} />
                  <div className="post-content">
                    <header>
                      <strong>{member.name}</strong>
                      <time>{time(m.at)}</time>
                    </header>
                    {m.reply && (
                      <div className="reply-quote">{replyMessage(m.reply)?.text || 'Mensagem'}</div>
                    )}
                    <div className="post-text">
                      {m.text}
                      {receipt && (
                        <div className="shared-receipt shared-pick">
                          <strong>
                            <Ticket /> {receipt.legs.length === 1 ? 'Simples' : 'Múltipla'} ·{' '}
                            {odd(receipt.odds)}
                          </strong>
                          {receipt.legs.map((l) => (
                            <span key={l.event}>
                              {l.selection} · {l.label}
                            </span>
                          ))}
                          <b>
                            {money(receipt.stake)} →{' '}
                            {money(
                              payoutCents(
                                receipt.stake,
                                receipt.legs.map((l) => l.odds),
                                receipt.boostPercent ?? receipt.boost,
                              ),
                            )}
                          </b>
                        </div>
                      )}
                    </div>
                    {!m.removed && (
                      <div className="post-actions">
                        <button data-action="reply" data-id={m.id} aria-label={'Responder a ' + member.name}>
                          <Reply />
                        </button>
                        {['🔥', '👏', '😂', '💚'].map((emoji) => (
                          <button
                            key={emoji}
                            data-action="react"
                            data-id={m.id}
                            data-emoji={emoji}
                            aria-label={'Reagir ' + emoji}
                            aria-pressed={!!m.reactions[emoji]?.includes(data.user)}
                          >
                            {emoji}
                            {m.reactions[emoji]?.length || ''}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              </Fragment>
            );
          })}
        </div>
        <div className="composer-wrap">
          {away && (
            <button className="jump-last" aria-label="Ir para o fim" onClick={bottom}>
              <ArrowDown />
            </button>
          )}
          {reply && (
            <div className="reply-preview">
              <Reply />
              <span>{replyMessage(reply)?.text || 'Mensagem'}</span>
              <button data-action="clearReply" aria-label="Cancelar resposta">
                <X />
              </button>
            </div>
          )}
          <form className="chat-composer" id="chat-form" onSubmit={() => setTickets(false)}>
            <input
              id="chat-input"
              name="text"
              enterKeyHint="send"
              placeholder="Escreve uma mensagem…"
              aria-label="Mensagem para o grupo"
              autoComplete="off"
              maxLength={2000}
              required
            />
            <button aria-label="Enviar mensagem">
              <Send />
            </button>
          </form>
          <div className="chat-error" role="alert"></div>
        </div>
      </div>
    </section>
  );
}

export function LeagueTools({ data, view }) {
  return (
    <section className="rail-box team-tools">
      <h2>
        <UsersRound />A tua liga
      </h2>
      {view === 'chat' &&
        data.ranking.slice(0, 5).map((u) => (
          <button key={u.id} data-action="member" data-user={u.id}>
            <Person user={u} />
            <span>{u.name}</span>
            <ChevronRight />
          </button>
        ))}
      {data.group.host === data.user && (
        <button data-action="invite">
          <UserPlus />
          Convidar amigos
          <ArrowUpRight />
        </button>
      )}
      <button data-action="history">
        <History />
        Épocas e troféus
        <ArrowUpRight />
      </button>
      <button data-action="activity">
        <Ticket />
        Atividade da liga
        <ArrowUpRight />
      </button>
    </section>
  );
}
