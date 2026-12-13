import { Selector } from './components/selector';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Chat, League, LeagueTools, Person } from './community';
import { Activity, Social } from './activity';
import { Casino } from './casino';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  Dices,
  Crown,
  Football,
  LayoutGrid,
  MessagesSquare,
  ShieldCheck,
  Ticket,
  Trophy,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';

import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';
import { Sports } from './sports';
import { Brand, Choice, Entry } from './entry';

const root = createRoot(document.getElementById('app'));
// Finish each command's render before the controller restores focus or attaches the live round.
export const showEntry = (props) => flushSync(() => root.render(<Entry {...props} />));
export const showPlatform = (props) => flushSync(() => root.render(<Platform {...props} />));

const destinations = [
  ['games', Football, 'Jogos'],
  ['bets', Ticket, 'Apostas'],
  ['league', Trophy, 'Liga'],
  ['chat', MessagesSquare, 'Conversa'],
];
function Nav({ view, mobile = false }) {
  const index = destinations.findIndex(([id]) => id === view);
  return (
    <nav
      className={mobile ? 'mobile-nav glass' : 'desktop-nav'}
      aria-label={mobile ? 'Navegação móvel' : 'Navegação principal'}
    >
      {destinations.map(([id, Icon, label]) => (
        <button
          key={id}
          data-action="nav"
          data-view={id}
          className={'nav-item' + (view === id ? ' active' : '')}
          aria-current={view === id ? 'page' : undefined}
        >
          <Icon />
          <span>{label}</span>
        </button>
      ))}
      {mobile && (
        <div
          className="dock-active-copy"
          aria-hidden="true"
          inert
          style={{
            clipPath:
              index === -1
                ? 'inset(0 100% 0 0)'
                : 'inset(0 ' + (3 - index) * 25 + '% 0 ' + index * 25 + '% round 18px)',
          }}
        >
          {destinations.map(([id, Icon, label]) => (
            <span className="nav-item" data-destination={id} key={id}>
              <Icon />
              <span>{label}</span>
            </span>
          ))}
        </div>
      )}
    </nav>
  );
}
function Sidebar({ view, data, environment }) {
  const rank = data.ranking.findIndex((u) => u.id === data.user) + 1;
  return (
    <aside className="sidebar">
      <Brand />
      <div className="side-spaces">
        {['sports', 'casino'].map((room, i) => (
          <button
            key={room}
            className={'side-room room-' + room}
            data-action="room"
            data-room={room}
            aria-pressed={view === 'games' && environment === room}
          >
            {i ? <Dices /> : <Football />}
            <strong>{i ? 'Casino' : 'Desporto'}</strong>
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <div className="side-label">A tua liga</div>
      <Nav view={view} />
      <div className="side-label">Gestão</div>
      <button className="nav-item" data-action="wallet">
        <Wallet />
        Carteira
      </button>
      <button className="nav-item" data-action="rules">
        <BookOpen />
        Regras da liga
      </button>
      <button
        className={view === 'choice' ? 'nav-item active' : 'nav-item'}
        aria-current={view === 'choice' ? 'page' : undefined}
        data-action="nav"
        data-view="choice"
      >
        <LayoutGrid />
        Ambientes
      </button>
      <div className="sidebar-bottom">
        {rank > 0 && (
          <button className="rank-teaser" data-action="nav" data-view="league">
            <Crown />
            <span>
              <small>Época {data.group.season || 1}</small>
              <strong>{rank}.º lugar</strong>
            </span>
            <ArrowUpRight />
          </button>
        )}
        <div className="virtual-note">
          <ShieldCheck />
          <span>
            Euros virtuais
            <br />
            Sem depósitos ou levantamentos.
          </span>
        </div>
        <button className="profile-button" data-action="profile">
          <Person user={data.me} />
          <span>
            <strong>{data.me.name}</strong>
            <small>{data.account?.demo ? 'Demonstração' : 'Conta privada'}</small>
          </span>
          <ChevronDown />
        </button>
      </div>
    </aside>
  );
}

function Header({ data, view, environment, money }) {
  const { group, me } = data;
  return (
    <header className="topbar">
      {view === 'choice' && <Brand />}
      <button className="mobile-brand" data-action="profile" aria-label="Abrir perfil">
        <img width="34" height="32" src="/assets/mark.svg" alt="" />
      </button>
      <button className="group-button" data-action="groups" title={group.name}>
        <span className="group-symbol">
          <UsersRound />
        </span>
        <span>
          {group.name}
          <small>
            {group.demo ? 'Demonstração' : 'Liga privada'} · {group.members.length}{' '}
            {group.members.length === 1 ? 'membro' : 'membros'}
          </small>
        </span>
        <ChevronDown />
      </button>
      {view === 'games' && <Selector environment={environment} />}
      <div className="header-actions">
        <button className="header-wallet" data-action="wallet">
          <Wallet />
          <strong>{money(me.cash)}</strong>
          <span>virtual</span>
        </button>
        <button className="icon-button" data-action="activity" aria-label="Ver atividade">
          <Bell />
        </button>
      </div>
    </header>
  );
}

function Slip({ legs, odd }) {
  return (
    <>
      <section className="rail-box slip-panel" aria-label="Boletim">
        <h2>
          <Ticket />
          Boletim <Badge variant={legs.length ? 'highlight' : 'default'}>{legs.length}</Badge>
        </h2>
        {legs.length ? (
          <div className="slip-list">
            {legs.map((leg) => (
              <div className="slip-pick" key={leg.event}>
                <div>
                  <small>{leg.label}</small>
                  <strong>
                    {leg.selection} <b>{odd(leg.odds)}</b>
                  </strong>
                </div>
                <button
                  data-action="removeLeg"
                  data-event={leg.event}
                  className="icon-button"
                  aria-label={'Remover ' + leg.selection}
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="no-picks">
            <Ticket />
            <strong>O boletim está vazio</strong>
            <p>Escolhe uma odd para começar.</p>
          </div>
        )}
      </section>
      {!!legs.length && (
        <button className="slip-float" data-action="slip">
          <Ticket />
          <span>
            Boletim <b>{legs.length}</b>
          </span>
          <strong>{odd(legs.reduce((n, leg) => n * leg.odds, 1))}</strong>
          <ArrowRight />
        </button>
      )}
    </>
  );
}

function Rail({ data, showSlip, legs, money, odd, signedMoney, view }) {
  const { me, group, ranking } = data;
  const days = Math.max(0, Math.ceil((group.end - Date.now()) / 86400000));
  return (
    <aside className="right-rail" aria-label="A tua liga">
      {showSlip && <Slip legs={legs} odd={odd} />}
      {(view === 'league' || view === 'chat') && <LeagueTools data={data} view={view} />}
      <section className="rail-box season-box">
        <h2>
          <ChartNoAxesColumn />
          Época {group.season || 1}
          <button data-action="wallet" className="icon-button" aria-label="Abrir carteira">
            <ArrowUpRight />
          </button>
        </h2>
        <dl>
          <div>
            <dt>Lucro</dt>
            <dd className={me.profit >= 0 ? 'positive' : 'negative'}>{signedMoney(me.profit)}</dd>
          </div>
          <div>
            <dt>Em jogo</dt>
            <dd>{money(me.reserved)}</dd>
          </div>
        </dl>
        <progress
          className="season-progress"
          max="100"
          value={Math.max(0, Math.min(100, ((Date.now() - group.start) / (group.end - group.start)) * 100))}
          aria-label="Tempo decorrido da época"
        />
        <small>{days === 0 ? 'Época terminada' : days === 1 ? 'Último dia' : days + ' dias restantes'}</small>
      </section>
      {view !== 'league' && view !== 'chat' && (
        <section className="rail-box podium">
          <h2>
            <Trophy />
            Classificação
            <button
              className="icon-button"
              data-action="nav"
              data-view="league"
              aria-label="Ver classificação"
            >
              <ArrowUpRight />
            </button>
          </h2>
          {ranking.slice(0, 3).map((u, i) => (
            <button data-action="member" data-user={u.id} key={u.id} className="podium-row">
              <span>{i + 1}</span>
              <Person user={u} />
              <strong>{u.name}</strong>
              <span className={u.profit >= 0 ? 'positive' : 'negative'}>{signedMoney(u.profit)}</span>
            </button>
          ))}
        </section>
      )}
      {view !== 'chat' && (
        <section className="rail-box conversation">
          <h2>
            <MessagesSquare />
            Conversa
            <button className="icon-button" data-action="nav" data-view="chat" aria-label="Abrir conversa">
              <ArrowUpRight />
            </button>
          </h2>
          <p>{data.messages.at(-1)?.text || 'Abre a conversa com o primeiro palpite.'}</p>
        </section>
      )}
    </aside>
  );
}

function Platform(props) {
  const { view, environment, data } = props;
  const sports = view === 'games' && environment === 'sports';
  const choice = view === 'choice';
  return (
    <div className={'platform view-' + view + (props.casino?.game?.id === 'slots' ? ' in-solaris' : '')}>
      <Sidebar {...props} />
      <div className="workspace">
        <Header {...props} />
        <div className="page-layout">
          <main id="main" tabIndex={-1}>
            {data.group.end <= Date.now() && (
              <section className="season-ended" role="status">
                <strong>Esta época terminou.</strong>
                <p>
                  {data.group.host === data.user
                    ? 'Liquida as entradas pendentes e abre a próxima época nas regras.'
                    : 'O anfitrião pode abrir a próxima época depois de liquidar as entradas pendentes.'}
                </p>
                <Button variant="secondary" data-action="rules">
                  Ver regras e próxima época
                </Button>
              </section>
            )}
            {choice ? (
              <Choice group={data.group} />
            ) : sports ? (
              <Sports {...props}>
                <Social {...props} />
              </Sports>
            ) : view === 'league' ? (
              <League {...props} />
            ) : view === 'chat' ? (
              <Chat {...props} />
            ) : view === 'bets' ? (
              <Activity {...props} />
            ) : (
              <Casino {...props} />
            )}
          </main>
          {!choice && (
            <Rail {...props} showSlip={sports || (props.legs.length > 0 && environment === 'sports')} />
          )}
        </div>
        <footer className="page-footer">
          <span>{data.group.demo ? 'Dados e perfis de demonstração' : 'Liga privada'} · Euros virtuais</span>
          <button data-action="connections" className="text-button">
            Ver ligações
          </button>
        </footer>
      </div>
      <Nav view={view} mobile />
    </div>
  );
}
