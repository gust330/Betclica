import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { ArrowRight, Check, Ticket, Trophy, Wallet, MessagesSquare } from 'lucide-react';
import { Brand } from './entry';
import { Selector } from './components/selector';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Badge } from './components/ui/badge';
import { Avatar, AvatarFallback } from './components/ui/avatar';
import './guide.css';

const palette = {
  bg: 'Fundo',
  surface: 'Painel',
  raised: 'Controlo',
  ink: 'Texto',
  muted: 'Legenda',
  lime: 'Seleção',
  positive: 'Lucro',
  coral: 'Perda',
};
function Swatch({ token, label }) {
  const [copied, copy] = useState(false);
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--' + token)
    .trim();
  async function save() {
    try {
      await navigator.clipboard.writeText(value);
      copy(true);
      setTimeout(() => copy(false), 1300);
    } catch {
      window.prompt('Copia o valor', value);
    }
  }
  return (
    <button className="swatch" onClick={save} title={'Copiar ' + value}>
      <span className={'sample sample-' + token} />
      <span>{label}</span>
      <code aria-live="polite">{copied ? 'Copiado' : value}</code>
    </button>
  );
}

function Guide() {
  const [environment, select] = useState('sports');
  const [choice, pick] = useState(0);
  const [query, search] = useState('');
  const [saved, save] = useState(false);
  return (
    <>
      <header>
        <Brand />
        <a href="/">
          Abrir a plataforma <ArrowRight />
        </a>
      </header>
      <h1>Sistema de design</h1>
      <section>
        <h2>Cor</h2>
        <p>
          Seleciona uma amostra para copiar a cor. O lima destaca a escolha atual. O saldo usa sempre um sinal
          além da cor.
        </p>
        <div className="colors">
          {Object.entries(palette).map(([key, label]) => (
            <Swatch key={key} token={key} label={label} />
          ))}
        </div>
      </section>
      <section>
        <h2>Tipografia</h2>
        <div className="type-row">
          <code>Barlow Condensed · 800</code>
          <span className="display">Noite de dérbi</span>
        </div>
        <div className="type-row">
          <code>Manrope · 800</code>
          <h3>Próximos jogos</h3>
        </div>
        <div className="type-row">
          <code>Manrope · 500</code>
          <span>As horas dos jogos seguem o fuso de Lisboa.</span>
        </div>
        <div className="type-row">
          <code>Numerais tabulares</code>
          <strong>
            19:45　<span className="positive">+28,40 €</span>　<span className="negative">−12,50 €</span>
          </strong>
        </div>
      </section>
      <section>
        <h2>Componentes</h2>
        <p>Experimenta os estados dos controlos com o rato ou o teclado. Os exemplos usam dados locais.</p>
        <div className="demo-row">
          <Button onClick={() => save(true)}>
            {saved ? (
              <>
                <Check />
                Guardado
              </>
            ) : (
              <>
                Guardar <ArrowRight />
              </>
            )}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              save(false);
              pick(0);
              search('');
              select('sports');
            }}
          >
            Repor exemplos
          </Button>
          <Button disabled>Indisponível</Button>
          <Badge variant="highlight">Época 1</Badge>
          <Avatar className="mint">
            <AvatarFallback>BC</AvatarFallback>
          </Avatar>
        </div>
        <div className="demo-row">
          <label className="field">
            Pesquisa
            <Input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Equipa ou competição"
            />
          </label>
          <div
            className="topbar"
            onClick={(e) => {
              const target = e.target.closest('button');
              if (target) select(target.dataset.environment);
            }}
          >
            <Selector environment={environment} />
          </div>
        </div>
        <div className="demo-row">
          <div className="odds-row">
            {['2,35', '3,25', '2,95'].map((price, i) => (
              <button
                key={i}
                className={'odd-button' + (choice === i ? ' selected' : '')}
                onClick={() => pick(i === choice ? -1 : i)}
                aria-pressed={choice === i}
              >
                <span>{['1', 'X', '2'][i]}</span>
                <strong>{price}</strong>
              </button>
            ))}
          </div>
          <span role="status">{choice < 0 ? 'Sem seleção' : ['Casa', 'Empate', 'Visitante'][choice]}</span>
        </div>
        <div className="demo-row">
          <Ticket />
          <Trophy />
          <Wallet />
          <MessagesSquare />
          <code>Lucide · 20 px</code>
        </div>
      </section>
      <section>
        <h2>Ritmo e movimento</h2>
        <p>
          Os controlos têm pelo menos 44 px de altura. Os raios partem de 12 px nos controlos e 20 px nos
          painéis. A pressão responde em 120 ms e o seletor desliza em 180 ms. Com teclado ou movimento
          reduzido, a seleção muda de imediato.
        </p>
      </section>
    </>
  );
}
addEventListener('keydown', () => (document.documentElement.dataset.input = 'keyboard'));
addEventListener('pointerdown', () => (document.documentElement.dataset.input = 'pointer'));
createRoot(document.getElementById('guide')).render(<Guide />);
