import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  RotateCw,
  Volume2,
  VolumeX,
  Info,
  History,
  Plus,
  Minus,
  ShieldCheck,
  FastForward,
  Maximize,
  Minimize,
} from 'lucide-react';
import { symbols, payTenths, gravity, columns, rows, multipliers, waves } from '../public/solaris.js';

const still = [1, 4, 0, 2, 7, 5, 6, 3, 7, 1, 4, 0, 0, 5, 2, 6, 3, 1, 2, 7, 1, 0, 5, 4, 4, 0, 6, 3, 1, 2];
const startOf = (i) => (i ? 1260 + (i - 1) * 1140 : 0);
const decimal = (n) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const ratio = (n) => decimal(n) + '×';
function Gem({ id }) {
  return <span aria-hidden="true" className={'gem gem-' + id} />;
}
export function SolarisRules() {
  return (
    <div className="solar-rules">
      <h3>Oito ou mais</h3>
      <p>
        Junta pelo menos oito símbolos iguais em qualquer posição. Cada conjunto paga uma vez, desaparece e
        deixa cair novos símbolos. Uma jogada pode ter até cinco cascatas.
      </p>
      <div>
        {symbols.map((name, i) => (
          <div key={name}>
            <Gem id={i} />
            <b>{name}</b>
            <span>{ratio(payTenths[i] / 10)}</span>
          </div>
        ))}
      </div>
      <p>
        O sorteio determina quantas cascatas acontecem, o multiplicador e um símbolo por cascata, com igual
        probabilidade. A grelha é construída para mostrar esse sorteio. As casas não são sorteios
        independentes.
      </p>
      <h3>Cascatas por jogada</h3>
      <p>{waves.map(([n, w]) => n + ' → ' + decimal(w / 10) + '%').join(' · ')}</p>
      <h3>Multiplicador da ronda</h3>
      <p>{multipliers.map(([n, w]) => ratio(n) + ' → ' + decimal(w / 10) + '%').join(' · ')}</p>
      <p>
        O multiplicador aplica-se à soma dos prémios de toda a ronda. O retorno máximo é 300× e o retorno
        teórico é 100% antes de arredondar por defeito ao cêntimo. Cada jogada é independente e pode perder a
        entrada inteira.
      </p>
      <button className="subtle-button full" data-action="casinoFairness">
        <ShieldCheck />
        Como verificar uma ronda
      </button>
    </div>
  );
}

function Board({ record, phase, started, sound }) {
  const screen = useRef(null);
  const [step, advance] = useState(0);
  const drawing = phase === 'revealing';
  const outcome = record?.outcome;
  const frames = outcome?.boards;
  const index = drawing ? Math.min(step, (frames?.length || 1) - 1) : (frames?.length || 1) - 1;
  const board = frames?.[index] || still;
  const win = drawing ? outcome?.wins?.[index] : undefined;
  useLayoutEffect(() => {
    if (!drawing || !frames) return;
    const elapsed = Math.max(0, performance.now() - started - startOf(index));
    const origins = gravity(frames[index - 1], outcome.wins[index - 1]);
    const anims = [],
      timers = [];
    const next = startOf(index + 1) - startOf(index);
    const play = (node, frames, length, delay) => {
      const anim = node.animate(frames, { duration: length, delay, fill: 'both' });
      anim.currentTime = elapsed;
      anims.push(anim);
    };
    for (const [i, node] of [...screen.current.children].entries()) {
      const x = i % columns,
        y = Math.floor(i / columns);
      const distance = origins[i] < 0 ? (index ? y + 1 : rows + 1) : (i - origins[i]) / columns;
      if (distance) {
        const delay = (index ? 22 : 64) * x + (4 - y) * 22;
        play(
          node,
          [
            { transform: 'translateY(-' + distance * 100 + '%)', easing: 'cubic-bezier(.44,0,.92,.72)' },
            { transform: 'translateY(0)', offset: 0.8, easing: 'ease-out' },
            { transform: 'translateY(-5%)', offset: 0.9, easing: 'ease-in' },
            { transform: 'none' },
          ],
          index ? 330 : 460,
          delay,
        );
      }
      if (win === board[i]) {
        play(
          node.firstElementChild,
          [
            { filter: 'none', transform: 'scale(1)' },
            {
              filter: 'brightness(1.48) drop-shadow(0 0 10px #ffcd49)',
              transform: 'scale(1.12)',
              offset: 0.35,
            },
            {
              filter: 'brightness(1.2) drop-shadow(0 0 5px #ffe380)',
              transform: 'scale(1.08)',
              offset: 0.76,
              opacity: 1,
            },
            { transform: 'scale(.4)', opacity: 0 },
          ],
          next - (index ? 530 : 842),
          index ? 530 : 842,
        );
      }
    }
    const schedule = (ms, fn) => timers.push(setTimeout(fn, Math.max(0, ms - elapsed)));
    for (let x = 0; x < 6; x++)
      schedule((index ? 300 : 420) + x * (index ? 22 : 64), () => sound(170 + x * 12, 0.06, 0.025));
    if (win !== undefined) {
      schedule(index ? 540 : 840, () => sound(523.25 * 2 ** (index / 12), 0.36, 0.1));
      schedule(next, () => advance(index + 1));
    }
    return () => {
      anims.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
    };
  }, [index, record?.id, drawing, started]);
  const hits = win !== undefined ? board.filter((n) => n === win).length : 0;
  return (
    <div className="solar-altar">
      <div
        className="solar-board"
        ref={screen}
        key={index}
        aria-label="Grelha de seis colunas e cinco linhas"
        role="group"
      >
        {board.map((id, i) => (
          <div className="solar-cell" data-symbol={id} role="img" aria-label={symbols[id]} key={i}>
            <Gem id={id} />
          </div>
        ))}
      </div>
      {hits > 0 && (
        <div className={'solar-hit' + (index ? ' subsequent' : '')} key={'wave' + index}>
          {hits} × {symbols[win]} · {ratio(payTenths[win] / 10)}
        </div>
      )}
    </div>
  );
}

export function Solaris({ casino, data, money }) {
  const { stake, record, phase, message, uncertain, started, rounds } = casino;
  const drawing = phase === 'revealing',
    done = phase === 'result' && record;
  const blocked = !!uncertain || !['idle', 'result'].includes(phase) || data.group.end <= Date.now();
  const [amount, setAmount] = useState(stake);
  const cost = Math.round(Number(amount.replace(',', '.')) * 100);
  const [audio, setAudio] = useState(false),
    [full, setFull] = useState(!!document.fullscreenElement);
  const ctx = useRef(null),
    enabled = useRef(false),
    input = useRef(null);
  function sound(frequency, duration, volume) {
    const ac = ctx.current;
    if (!ac || !enabled.current) return;
    const at = ac.currentTime,
      o = ac.createOscillator(),
      gain = ac.createGain();
    o.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    o.connect(gain);
    gain.connect(ac.destination);
    o.start();
    o.stop(at + duration + 0.01);
  }
  function toggleSound() {
    ctx.current ??= new AudioContext();
    ctx.current.resume();
    enabled.current = !audio;
    setAudio(!audio);
    sound(523, 0.22, 0.07);
  }
  function change(direction) {
    const v = Math.round(Number(input.current.value.replace(',', '.')) * 100) || 0;
    input.current.value = decimal(Math.min(10000000, Math.max(1, v + direction * 100)) / 100).replace(
      /[\s\u00a0]/g,
      '',
    );
    input.current.dispatchEvent(new Event('input', { bubbles: true }));
  }
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      ctx.current?.close();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  const wins = record?.outcome?.wins || [];
  const mult = wins.length ? record.outcome.multiplier : 1;
  return (
    <section className="solaris">
      <div className="solar-scene">
        <header className="casino-game-heading solar-header">
          <button
            className="solar-tool"
            data-action="casinoBack"
            aria-label="Voltar ao Casino"
            disabled={drawing}
          >
            <ArrowLeft />
            <span>Casino</span>
          </button>
          <div className="solar-tools">
            <button aria-label="Regras e pagamentos" className="solar-tool" data-action="solarRules">
              <Info />
            </button>
            <button aria-label="Histórico de rondas" className="solar-tool" data-action="solarHistory">
              <History />
            </button>
            {typeof AudioContext !== 'undefined' && (
              <button aria-label="Som" aria-pressed={audio} className="solar-tool" onClick={toggleSound}>
                {audio ? <Volume2 /> : <VolumeX />}
              </button>
            )}
            {document.fullscreenEnabled && (
              <button
                className="solar-tool"
                aria-label="Ecrã inteiro"
                aria-pressed={full}
                onClick={() => {
                  (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
                    () => {},
                  );
                }}
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            )}
          </div>
        </header>
        <div className="solar-machine">
          <h1 id="casino-game-title" tabIndex={-1}>
            Solaris
          </h1>
          <div className="solar-stage casino-stage" data-game="slots" data-phase={phase}>
            <Board
              record={record}
              key={record?.id || 'ready'}
              phase={phase}
              started={started}
              sound={sound}
            />
            <div className="solar-message casino-result" role="status">
              {drawing ? (
                <>
                  <span>{wins.length && mult > 1 ? 'Multiplicador ' + ratio(mult) : 'A revelar…'}</span>
                  <button type="button" data-action="casinoSkip">
                    <FastForward /> Mostrar resultado
                  </button>
                </>
              ) : done ? (
                <>
                  <strong>
                    {record.payout ? 'Retorno ' + money(record.payout) : 'Sem retorno nesta ronda'}
                  </strong>
                  <small className="casino-ranking-impact">
                    {wins.length
                      ? wins.length +
                        ' ' +
                        (wins.length === 1 ? 'cascata' : 'cascatas') +
                        ' · ' +
                        ratio(mult) +
                        ' · '
                      : ''}
                    Lucro {money(record.payout - record.stake)}
                  </small>
                </>
              ) : phase === 'idle' ? (
                'Junta 8 ou mais símbolos iguais'
              ) : (
                'A confirmar a ronda…'
              )}
            </div>
          </div>
        </div>
        <form id="casino-form" className="solar-console" onSubmit={() => sound(98, 0.18, 0.06)}>
          <div className="solar-cash">
            <small>Saldo virtual</small>
            <strong>{drawing ? '…' : money(data.me.cash)}</strong>
          </div>
          <fieldset disabled={blocked}>
            <legend className="sr-only">Entrada em euros virtuais</legend>
            <button type="button" aria-label="Diminuir um euro" onClick={() => change(-1)}>
              <Minus />
            </button>
            <label>
              Entrada (€)
              <input
                ref={input}
                id="casino-stake"
                name="stake"
                onInput={(e) => setAmount(e.currentTarget.value)}
                inputMode="decimal"
                required
                defaultValue={stake}
                autoComplete="off"
                aria-describedby="casino-error"
              />
            </label>
            <button type="button" aria-label="Adicionar um euro" onClick={() => change(1)}>
              <Plus />
            </button>
          </fieldset>
          <button type="submit" className="solar-spin" id="casino-play" disabled={blocked}>
            <RotateCw />
            <span>Rodar</span>
            <span className="sr-only">
              {Number.isSafeInteger(cost) && cost > 0 ? money(cost) : 'Entrada inválida'}
            </span>
          </button>
          <div className="solar-last">
            <small>Último retorno</small>
            <strong>{rounds.length ? money(rounds[0].payout) : '—'}</strong>
          </div>
          <div className="solar-log">
            {done && (
              <button type="button" data-action="casinoProof" data-round={record.id}>
                <ShieldCheck />
                Verificar
              </button>
            )}
          </div>
          <div className="form-error" id="casino-error" role="alert">
            {message}
          </div>
          {uncertain && phase === 'idle' && (
            <button className="lime-button recover-solar" type="button" data-action="casinoRecover">
              Recuperar ronda
            </button>
          )}
        </form>
      </div>
      <details className="casino-commit solar-commit">
        <summary>Compromisso da próxima ronda · Euros virtuais</summary>
        <code>{data.casino?.active?.commitment}</code>
      </details>
    </section>
  );
}
