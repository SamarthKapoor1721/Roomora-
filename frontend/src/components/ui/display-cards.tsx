import { useId, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, Sparkles, type LucideIcon } from 'lucide-react';
import './display-cards.css';

export interface DisplayCardProps {
  title: string;
  description: string;
  icon?: LucideIcon;
}

interface DisplayCardsProps {
  cards: readonly DisplayCardProps[];
  activeIndex: number;
  onSelect: (index: number) => void;
  label: string;
}

export default function DisplayCards({ cards, activeIndex, onSelect, label }: DisplayCardsProps) {
  const id = useId();
  const count = cards.length;
  if (!count) return null;

  const current = activeIndex % count;
  const stackDepth = Math.min(count - 1, 3);
  const move = (direction: number) => {
    onSelect((current + direction + count) % count);
  };

  return (
    <div
      className="display-cards"
      role="group"
      aria-label={label}
      onKeyDown={(event) => {
        if (count < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }}
    >
      <div className="display-cards-stage" style={{ '--stack-depth': stackDepth } as CSSProperties}>
        {cards.map(({ title, description, icon: CardIcon = Sparkles }, index) => {
          const depth = (index - current + count) % count;
          if (depth > stackDepth) return null;

          const descriptionId = `${id}-description-${index}`;
          return (
            <button
              key={title}
              type="button"
              className="display-card"
              style={{ '--card-depth': depth, zIndex: stackDepth - depth } as CSSProperties}
              aria-label={`Step ${index + 1}, ${title}`}
              aria-describedby={descriptionId}
              aria-current={depth === 0 ? 'step' : undefined}
              onClick={() => onSelect(index)}
            >
              <span className="display-card-heading">
                <span className="display-card-icon" aria-hidden="true"><CardIcon size={17} /></span>
                <span>{title}</span>
              </span>
              <span id={descriptionId} className="display-card-description">{description}</span>
              <span className="display-card-step" aria-hidden="true">
                Step {String(index + 1).padStart(2, '0')}
              </span>
            </button>
          );
        })}
      </div>

      {count > 1 && (
        <div className="flex items-center justify-center gap-4">
          <button type="button" className="display-cards-arrow" aria-label="Previous step" onClick={() => move(-1)}>
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <span className="min-w-12 text-center text-sm font-medium tabular-nums text-ink-700" aria-live="polite" aria-atomic="true">
            {current + 1} / {count}<span className="sr-only"> {cards[current].title}</span>
          </span>
          <button type="button" className="display-cards-arrow" aria-label="Next step" onClick={() => move(1)}>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
