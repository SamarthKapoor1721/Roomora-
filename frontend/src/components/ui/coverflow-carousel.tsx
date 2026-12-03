import { useCallback, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import './coverflow-carousel.css';

export interface CoverflowSlide {
  src: string;
  alt: string;
}

interface CoverflowCarouselProps {
  slides: readonly CoverflowSlide[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  label: string;
}

interface CoverflowDrag {
  pointerId: number;
  left: number;
  position: number;
  moved: boolean;
}

const gap = 0.05;

function wrap(value: number, count: number) {
  return ((value % count) + count) % count;
}

export function CoverflowCarousel({ slides, selectedIndex, onSelect, label }: CoverflowCarouselProps) {
  const count = slides.length;
  const reducedMotion = useReducedMotion();
  const cardsRef = useRef<(HTMLDivElement | null)[]>([]);
  const positionRef = useRef(selectedIndex);
  const targetRef = useRef(selectedIndex);
  const widthRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const dragRef = useRef<CoverflowDrag | null>(null);

  // Paint fractional positions directly so dragging does not re-render the slides.
  const paint = useCallback(() => {
    const width = widthRef.current;
    if (!width) return;

    cardsRef.current.forEach((card, index) => {
      if (!card) return;
      const offset = wrap(index - positionRef.current + count / 2, count) - count / 2;
      const distance = Math.abs(offset);
      const ramp = distance ** 0.56;
      const tilt = Math.min(44 * ramp, 82) * Math.sign(offset);
      const pitch = width * (1 + gap);
      // Fade out at the wrap point so the far card can switch sides invisibly.
      const edge = count === 1 ? 1 : Math.min(1, Math.max(0, count / 2 - distance));
      card.style.transform = `translateX(calc(-50% + ${offset * pitch}px)) translateZ(${-0.6 * width * ramp}px) rotateY(${-tilt}deg)`;
      card.style.opacity = String(Math.max(0, 1 - 0.1 * distance) * edge);
      card.style.zIndex = String(count - Math.round(distance));
      card.style.pointerEvents = distance < 2 ? '' : 'none';
    });
  }, [count]);

  const cancelFrame = useCallback(() => {
    if (frameRef.current === null) return;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  const settle = useCallback((target: number) => {
    cancelFrame();
    targetRef.current = target;
    if (reducedMotion) {
      positionRef.current = target;
      paint();
      return;
    }

    const advance = () => {
      const remaining = target - positionRef.current;
      if (Math.abs(remaining) < 0.002) {
        positionRef.current = target;
        frameRef.current = null;
        paint();
        return;
      }
      positionRef.current += remaining * 0.18;
      paint();
      frameRef.current = requestAnimationFrame(advance);
    };
    frameRef.current = requestAnimationFrame(advance);
  }, [cancelFrame, paint, reducedMotion]);

  const nearestTarget = useCallback((index: number) => {
    return index + Math.round((positionRef.current - index) / count) * count;
  }, [count]);

  useLayoutEffect(() => {
    const card = cardsRef.current[0];
    if (!card) return;
    const measure = () => {
      widthRef.current = card.offsetWidth;
      paint();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => observer.disconnect();
  }, [paint]);

  useLayoutEffect(() => {
    if (!count || wrap(targetRef.current, count) === selectedIndex) return;
    dragRef.current = null;
    settle(nearestTarget(selectedIndex));
  }, [count, nearestTarget, selectedIndex, settle]);

  useLayoutEffect(() => cancelFrame, [cancelFrame]);

  if (!count) return null;

  const select = (target: number) => {
    settle(target);
    onSelect(wrap(target, count));
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (count < 2 || !event.isPrimary || event.button !== 0) return;
    cancelFrame();
    dragRef.current = {
      pointerId: event.pointerId,
      left: event.clientX,
      position: positionRef.current,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId || !widthRef.current) return;
    const distance = event.clientX - current.left;
    if (!current.moved && Math.abs(distance) < 6) return;
    current.moved = true;
    positionRef.current = current.position - distance / (widthRef.current * (1 + gap));
    paint();
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (event.type !== 'pointerup') {
      settle(targetRef.current);
    } else if (current.moved) {
      select(Math.round(positionRef.current));
    } else {
      const { currentTarget, clientX, clientY } = event;
      const hit = currentTarget.ownerDocument.elementFromPoint(clientX, clientY);
      const slide = hit?.closest<HTMLElement>('[data-coverflow-index]');
      if (slide && currentTarget.contains(slide)) {
        select(nearestTarget(Number(slide.dataset.coverflowIndex)));
        return;
      }

      // The stage itself can receive a click between the tilted photos.
      const { left, width } = currentTarget.getBoundingClientRect();
      const offset = clientX - left - width / 2;
      const direction = Math.abs(offset) > widthRef.current / 2 ? Math.sign(offset) : 0;
      select(targetRef.current + direction);
    }
  };

  return (
    <div className="coverflow-carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className="coverflow-viewport"
        tabIndex={0}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onKeyDown={(event) => {
          if (count < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
          event.preventDefault();
          select(targetRef.current + (event.key === 'ArrowLeft' ? -1 : 1));
        }}
      >
        <div className="coverflow-stage">
          {slides.map(({ src, alt }, index) => (
            <div
              key={src}
              ref={(card) => { cardsRef.current[index] = card; }}
              className="coverflow-card"
              data-coverflow-index={index}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${count}`}
              aria-hidden={index !== selectedIndex}
            >
              <img src={src} alt={alt} className="h-full w-full object-cover" draggable={false} loading="lazy" />
            </div>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="coverflow-controls">
          <button type="button" className="coverflow-arrow" aria-label="Previous image" onClick={() => select(targetRef.current - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div className="coverflow-pagination" role="group" aria-label="Choose an image">
            {slides.map(({ src, alt }, index) => (
              <button
                key={src}
                type="button"
                className="coverflow-dot"
                aria-label={`Image ${index + 1}, ${alt}`}
                aria-current={index === selectedIndex ? 'true' : undefined}
                onClick={() => select(nearestTarget(index))}
              />
            ))}
          </div>
          <button type="button" className="coverflow-arrow" aria-label="Next image" onClick={() => select(targetRef.current + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <span className="sr-only" aria-live="polite">{selectedIndex + 1} / {count} {slides[selectedIndex]?.alt}</span>
        </div>
      )}
    </div>
  );
}
