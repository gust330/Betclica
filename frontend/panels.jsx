import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, History, X, Zap } from 'lucide-react';
import { Switch } from './community';
import { TicketCard, Pool, Challenge } from './activity';
import { Rounds } from './casino';
import { Button } from './components/ui/button';

// The native dialog owns focus and dismissal. Release its React tree when changing panels or after exit.
export function panel(Component, props) {
  return (node) => {
    const root = createRoot(node);
    flushSync(() => root.render(<Component {...props} />));
    return () => root.unmount();
  };
}

function Ledger({ rows, signedMoney, time }) {
  return (
    <div className="ledger">
      {rows.map((l) => (
        <div key={l.id}>
          <i className="ledger-marker" aria-hidden="true">
            {l.amount < 0 ? <ArrowUpRight /> : <ArrowDownLeft className="positive" />}
          </i>
          <span>
            <strong>{l.label}</strong>
            <small>
              {new Date(l.at).toLocaleDateString('pt-PT')} · {time(l.at)}
            </small>
          </span>
          <strong className={l.amount >= 0 ? 'positive' : 'negative'}>{signedMoney(l.amount)}</strong>
        </div>
      ))}
      {!rows.length && <p className="muted">Sem movimentos nesta seleção.</p>}
    </div>
  );
}
export function WalletPanel(props) {
  const {
    data: { group, me },
    money,
    rows,
    more,
    initial,
  } = props;
  const [filter, select] = useState(initial || 'all');
  const filtered = rows.filter((l) => filter === 'all' || (filter === 'in' ? l.amount >= 0 : l.amount < 0));
  return (
    <>
      <section className="cash-card modal-balance">
        <header>
          <small>Época {group.season || 1} · EUR virtual</small>
          <img src="/assets/mark.svg" height="28" alt="" />
        </header>
        <small>Saldo disponível</small>
        {money(me.cash)}
        <footer>
          <span>
            Em jogo<b>{money(me.reserved)}</b>
          </span>
          <span>
            Resgates recebidos<b>{money(me.grants)}</b>
          </span>
        </footer>
      </section>
      <div className="wallet-actions">
        <Button variant="secondary" data-action="history">
          <History /> Épocas
        </Button>
        {group.demo && (
          <Button variant="secondary" data-action="results">
            <CalendarDays /> Simular resultados
          </Button>
        )}
      </div>
      <h3>Movimentos</h3>
      <div data-ledger-filter={filter}>
        <Switch
          value={filter}
          change={select}
          options={[
            ['all', 'Todos'],
            ['in', 'Entradas'],
            ['out', 'Saídas'],
          ]}
          label="Filtrar movimentos"
        />
      </div>
      <Ledger {...props} rows={filtered} />
      {more && (
        <Button variant="secondary" className="full" data-action="olderLedger">
          Carregar movimentos anteriores
        </Button>
      )}
      <details>
        <summary>Resgate de saldo</summary>
        <p className="fine-print">
          {group.rescueCount} resgates de {money(group.rescueAmount)} por época se o património for inferior a{' '}
          {money(group.rescueThreshold)}. Já recebeste {me.rescues}. Os resgates ficam fora do lucro.
        </p>
        <Button variant="secondary" className="full" data-action="rescue" disabled={group.end <= Date.now()}>
          Pedir resgate
        </Button>
      </details>
    </>
  );
}

export function SlipPanel({ legs, odd, stake = '20', boost, data, money }) {
  if (!legs.length)
    return (
      <div className="empty-room">
        <h3>Boletim vazio</h3>
        <p>Escolhe uma odd para começar.</p>
      </div>
    );
  const promo = data.promotion,
    unavailable = data.boostUsed || !promo || promo.expires < Date.now();
  return (
    <form id="bet-form">
      <h3>{legs.length === 1 ? 'Aposta simples' : 'Múltipla · todas as seleções têm de ganhar'}</h3>
      <div className="slip-legs">
        {legs.map((l) => (
          <div className="slip-leg" key={l.event}>
            <span>
              <strong>{l.selection}</strong>
              <small>{l.label}</small>
              {l.deadline && (
                <small>Prazo de resultado · {new Date(l.deadline).toLocaleString('pt-PT')}</small>
              )}
            </span>
            <b>{odd(l.odds)}</b>
            <button
              type="button"
              className="icon-button"
              data-action="removeLeg"
              data-event={l.event}
              aria-label={'Remover ' + l.selection}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <label className="field">
        Valor da entrada (€ virtuais)
        <span className="money-input">
          <input
            name="stake"
            inputMode="decimal"
            defaultValue={stake}
            required
            pattern="[0-9]+([,.][0-9]{1,2})?"
            aria-label="Valor em euros virtuais"
          />
          <span>EUR</span>
        </span>
      </label>
      <div className="quick-stakes">
        {[5, 10, 20, 50].map((n) => (
          <button type="button" className="subtle-button" data-action="quickStake" data-value={n} key={n}>
            {n} €
          </button>
        ))}
      </div>
      <label className="boost-toggle" hidden={!promo}>
        <input type="checkbox" name="boost" defaultChecked={!!boost && !unavailable} disabled={unavailable} />
        <Zap />+{promo?.percent || 0}% no lucro{' '}
        <span>
          {data.boostUsed ? 'Utilizado' : unavailable ? 'Indisponível' : 'Máx. ' + money(promo.cap)}
        </span>
      </label>
      <dl className="slip-summary">
        <div>
          <dt>Saldo disponível</dt>
          <dd>{money(data.me.cash)}</dd>
        </div>
        <div>
          <dt>Odd combinada</dt>
          <dd>{odd(legs.reduce((a, l) => a * l.odds, 1))}</dd>
        </div>
        <div>
          <dt>Retorno potencial</dt>
          <dd aria-live="polite" id="potential" />
        </div>
      </dl>
      <p className="fine-print">
        Confirmamos as odds antes de reservar a entrada. Se mudarem, podes revê-las.
      </p>
      <button className="lime-button full">
        Confirmar aposta <ArrowUpRight />
      </button>
      <p className="fine-print">
        Euros virtuais. Sem resultado em 48 horas após o início previsto, a seleção é anulada.
      </p>
    </form>
  );
}

export function ArchivePanel(props) {
  const { history: h, data, money } = props;
  const bets = h.bets.filter((b) => b.user === data.user);
  return (
    <>
      <h3>Os teus boletins desportivos</h3>
      <div className="paper-list">
        {bets.map((b) => (
          <TicketCard key={b.id} {...props} bet={b} archived />
        ))}
      </div>
      {!bets.length && <p className="fine-print">Sem boletins nesta época.</p>}
      {[
        [h.challenges, Challenge, 'Desafios entre amigos'],
        [h.pools, Pool, 'Potes'],
      ].map(([rows, Card, title]) => (
        <section key={title}>
          <h3>{title}</h3>
          {rows
            .slice()
            .sort((a, b) => b.at - a.at)
            .map((record) => (
              <Card key={record.id} {...props} record={record} archived />
            ))}
          {!rows.length && <p className="fine-print">Sem registos nesta época.</p>}
        </section>
      ))}
      <h3>Casino</h3>
      <Rounds rounds={h.casinoRounds} money={money} />
      <h3>Os teus movimentos</h3>
      <Ledger
        {...props}
        rows={h.ledger
          .filter((l) => l.user === data.user)
          .slice()
          .reverse()}
      />
    </>
  );
}
