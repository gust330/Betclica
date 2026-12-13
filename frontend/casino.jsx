import { Solaris } from './solaris';
import { ArrowUpRight, ChevronLeft, Search, ShieldCheck, History } from 'lucide-react';
import { useRef, useLayoutEffect } from 'react';
import { Button } from './components/ui/button';
import { CASINO_GAMES } from '../public/casino-rules.js';

export function Rounds({ rounds = [], money }) {
  const settled = rounds.filter((r) => r.status === 'settled');
  if (!settled.length) return <p className="room-note">Ainda não há rondas concluídas.</p>;
  return (
    <div className="rounds">
      {settled.map((r) => {
        const game = CASINO_GAMES.find((g) => g.id === r.game);
        return (
          <button key={r.id} data-action="casinoProof" data-round={r.id} title="Verificar ronda">
            <i className={'mini-art cover-' + r.game} />
            <span>
              <b>{r.game === 'slots' && r.version === 1 ? 'Três Estrelas' : game?.name}</b>
              <small>
                {new Date(r.finishedAt).toLocaleString('pt-PT', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </span>
            <span>
              <small>Entrada</small>
              {money(r.stake)}
            </span>
            <span>
              <small>Retorno</small>
              <strong className={r.payout > r.stake ? 'positive' : ''}>{money(r.payout)}</strong>
            </span>
            <ShieldCheck />
          </button>
        );
      })}
    </div>
  );
}

// The existing animation and live quote controllers own these nodes during a round.
function GameTable({ markup }) {
  const table = useRef(null);
  useLayoutEffect(() => {
    table.current.innerHTML = markup;
  });
  return <div className="casino-game-layout" ref={table} />;
}

export function Casino({ casino, money, data }) {
  const { game, markup, rounds, category, search, list, uncertain, rules } = casino;
  if (game?.id === 'slots') return <Solaris casino={casino} money={money} data={data} />;
  if (game)
    return (
      <section className={'casino-game-page color-' + game.color}>
        <header className="casino-game-heading">
          <Button variant="secondary" data-action="casinoBack" aria-label="Todos os jogos">
            <ChevronLeft />
            <span>Jogos</span>
          </Button>
          <h1 id="casino-game-title" tabIndex={-1}>
            {game.name}
          </h1>
          <Button variant="secondary" data-action="casinoFairness" aria-label="Verificação da ronda">
            <ShieldCheck />
            <span>Verificação</span>
          </Button>
        </header>
        <GameTable markup={markup} />
        <details className="casino-rules">
          <summary>Probabilidades, retornos e regras</summary>
          <p>{rules}</p>
          <p>
            {game.id === 'crash'
              ? 'Alvos a partir de 1× têm retorno teórico de 100% antes de arredondar ao cêntimo. Levantar abaixo de 1× devolve apenas parte da entrada.'
              : 'Retorno teórico de 100% antes de arredondar o retorno por defeito ao cêntimo.'}{' '}
            Cada ronda é independente. Uma tabela justa não garante lucro numa sessão.
          </p>
        </details>
        <div className="table-title">
          <h2>
            <History />
            Últimas rondas
          </h2>
        </div>
        <Rounds rounds={rounds} money={money} />
      </section>
    );

  return (
    <section className="casino-lounge">
      <header className="club-banner">
        <div>
          <h1 id="casino-lounge-title" tabIndex={-1}>
            Casino
          </h1>
          <p>Solaris · O templo do sol</p>
        </div>
        <button className="open-solar" data-action="casinoGame" data-game="slots">
          Abrir Solaris <ArrowUpRight />
        </button>
      </header>
      {uncertain && (
        <p className="casino-notice">
          Tens uma ronda por confirmar.{' '}
          <Button variant="secondary" data-action="casinoRecover">
            Recuperar ronda
          </Button>
        </p>
      )}
      <div className="table-title">
        <h2>Jogos</h2>
        <button className="verify-lounge" data-action="casinoFairness" aria-label="Como verificar uma ronda">
          <ShieldCheck />
        </button>
        <label className="search-field">
          <Search />
          <input
            aria-label="Procurar jogos"
            id="casino-search"
            type="search"
            defaultValue={search}
            placeholder="Procurar jogos"
          />
        </label>
      </div>
      <div className="view-switch" role="group" aria-label="Categorias de casino">
        {['Todos', 'Clássicos', 'Instantâneos', 'Mesa', 'Multiplicadores'].map((c) => (
          <button key={c} data-action="casinoCategory" data-category={c} aria-pressed={c === category}>
            {c}
          </button>
        ))}
      </div>
      <div className="casino-grid">
        {list.map((g) => (
          <button
            key={g.id}
            className={'casino-cover cover-' + g.id + ' color-' + g.color}
            data-action="casinoGame"
            data-game={g.id}
          >
            <span className="cover-art" aria-hidden="true" />
            <span className="cover-label">
              <strong>{g.name}</strong>
              <span>{g.description}</span>
            </span>
            <ArrowUpRight className="cover-play" />
          </button>
        ))}
        {!list.length && (
          <p className="casino-empty">Nenhum jogo encontrado. Tenta outro nome ou categoria.</p>
        )}
      </div>
      <div className="table-title">
        <h2>
          <History />
          As tuas últimas rondas
        </h2>
      </div>
      <Rounds rounds={rounds} money={money} />
      <footer className="casino-footer">
        <p>
          Jogos instantâneos e alvos Crash a partir de 1× têm 100% de retorno teórico antes do arredondamento
          em cêntimos. No Crash, levantar abaixo de 1× devolve menos do que a entrada. Cada ronda é
          independente.
        </p>
        <p>Só euros virtuais. Sem depósitos, levantamentos ou prémios convertíveis.</p>
      </footer>
    </section>
  );
}
