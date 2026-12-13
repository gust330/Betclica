import { useState } from 'react';
import { ArrowUpRight, ArrowRight, ShieldCheck, Dices, Football, UsersRound, KeyRound } from 'lucide-react';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';

export function Brand() {
  return (
    <a className="wordmark" href="/" aria-label="Betclica">
      <img src="/assets/mark.svg" width="40" height="38" alt="" />
      <span>Betclica</span>
    </a>
  );
}

function Login({ config, verify }) {
  const enabled = config.google || config.email;
  return (
    <>
      <h1>{verify ? 'Confirma o teu email' : enabled ? 'Entra na liga' : 'Joga com amigos'}</h1>
      <p>
        {verify
          ? 'Introduz o código que enviámos para o teu email.'
          : 'Combina palpites, desafia a malta e descobre quem acaba a época no topo.'}
      </p>
      {verify ? (
        <>
          <form id="auth-verify-form">
            <label className="field">
              Código de 6 dígitos
              <Input
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
              />
            </label>
            <Button type="submit" size="lg">
              Entrar na Betclica <ArrowRight />
            </Button>
          </form>
          <Button variant="link" data-action="authAgain">
            Usar outro email
          </Button>
        </>
      ) : (
        <>
          {config.google && (
            <a href="/auth/google" className="subtle-button full action-lg">
              Continuar com Google
            </a>
          )}
          {config.email && (
            <form id="auth-email-form">
              <label className="field">
                Email
                <Input
                  name="email"
                  placeholder="nome@exemplo.pt"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  required
                />
              </label>
              <Button type="submit" size="lg">
                Receber código <ArrowRight />
              </Button>
            </form>
          )}
          {!enabled && !config.demo && (
            <p role="status">A entrada por email e Google está indisponível neste servidor.</p>
          )}
          {config.demo && (
            <Button data-action="enterDemo" size="lg" variant={enabled ? 'secondary' : 'default'}>
              Experimentar a demonstração <ArrowRight />
            </Button>
          )}
          {!enabled && config.demo && (
            <p className="demo-info">
              Nesta versão, a entrada é feita com uma conta de demonstração e jogos simulados.
            </p>
          )}
        </>
      )}
    </>
  );
}

export function Entry({ bootstrap, verify }) {
  const { account, config } = bootstrap;
  const [login, setLogin] = useState(false);
  const credentials = config.email || config.google;
  if (
    !account &&
    !verify &&
    !login &&
    !new URL(location.href).searchParams.has('login') &&
    (credentials || config.demo)
  ) {
    return (
      <main className="portal" id="main" tabIndex={-1}>
        <header className="portal-header">
          <Brand />
          <div>
            {config.demo && (
              <Button variant={credentials ? 'secondary' : 'default'} data-action="enterDemo">
                {location.hash === '#solaris' ? 'Experimentar Solaris' : 'Experimentar a demonstração'}
                <ArrowRight />
              </Button>
            )}
            {credentials && (
              <Button onClick={() => setLogin(true)}>
                Entrar <ArrowRight />
              </Button>
            )}
          </div>
        </header>
        <Choice visitor login={credentials ? () => setLogin(true) : null} />
        <p className="page-error" role="alert" />
      </main>
    );
  }
  return (
    <main className="access" id="main" tabIndex={-1}>
      <div className="entry-art">
        <Brand />
        <div className="entry-caption">
          <span>A tua liga.</span>
          <span>As tuas regras.</span>
        </div>
      </div>
      <div className="entry-panel">
        <section className="entry-form">
          {account ? (
            <>
              <h1>A tua próxima liga</h1>
              <p>Olá, {account.name}. Cria uma liga privada ou usa o convite de um amigo.</p>
              <Button size="lg" data-action="createGroup">
                <UsersRound /> Criar liga privada
              </Button>
              <Button size="lg" variant="secondary" data-action="joinGroup">
                <KeyRound /> Entrar com convite
              </Button>
              <Button variant="link" data-action="profile">
                O meu perfil
              </Button>
            </>
          ) : (
            <Login config={config} verify={verify} />
          )}
          <p className="page-error" role="alert">
            {new URL(location.href).searchParams.get('login') === 'error'
              ? 'Não foi possível concluir a entrada com Google. Tenta novamente.'
              : ''}
          </p>
        </section>
        <footer>
          <span>
            <ShieldCheck />
            Só euros virtuais. Sem depósitos ou prémios resgatáveis.
          </span>
          <Button variant="link" data-action="privacy">
            Dados e privacidade
          </Button>
        </footer>
      </div>
    </main>
  );
}

export function Choice({ group, visitor = false, login }) {
  return (
    <section className="choice">
      <h1 className="sr-only">Escolhe entre Desporto e Casino</h1>
      <div className="destinations">
        {[
          ['sports', Football, 'Desporto', 'Futebol e basquetebol'],
          ['casino', Dices, 'Casino', 'Solaris e mais 8 jogos'],
        ].map(([key, Icon, title, subtitle]) => (
          <button
            key={key}
            type="button"
            className={'destination ' + key}
            data-action={visitor ? (login ? undefined : 'enterWorld') : 'environment'}
            data-environment={key}
            onClick={login || undefined}
          >
            <span className="world-art" aria-hidden="true" />
            <span className="world-copy">
              <span className="world-detail">
                <Icon />
                {subtitle}
              </span>
              <strong>{title}</strong>
              <span className="world-enter">
                {visitor && !login ? 'Jogar na demonstração' : 'Entrar'} <ArrowUpRight />
              </span>
            </span>
          </button>
        ))}
        <div className="seam" aria-hidden="true">
          <img src="/assets/mark.svg" alt="" />
        </div>
      </div>
      <footer className="portal-bottom">
        <span>
          <ShieldCheck /> {group ? 'Saldo e classificação comuns à liga' : 'Ligas privadas entre amigos'} ·
          Euros virtuais
        </span>
        <button data-action={group ? 'rules' : 'privacy'}>
          {group ? 'Regras da liga' : 'Privacidade'} <ArrowUpRight />
        </button>
      </footer>
    </section>
  );
}
