import { Football, Dices } from 'lucide-react';
export function Selector({ environment }) {
  const rooms = [
    ['sports', Football, 'Desporto'],
    ['casino', Dices, 'Casino'],
  ];
  return (
    <div className="environment-switch" role="group" aria-label="Ambiente de jogo">
      <div className="environment-tabs" data-environment={environment}>
        {rooms.map(([id, Icon, label]) => (
          <button
            key={id}
            className="environment-tab"
            data-action="environment"
            data-environment={id}
            aria-pressed={environment === id}
          >
            <Icon />
            {label}
          </button>
        ))}
        <span className="environment-active-copy" aria-hidden="true" inert>
          {rooms.map(([id, Icon, label]) => (
            <span key={id}>
              <Icon />
              {label}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
