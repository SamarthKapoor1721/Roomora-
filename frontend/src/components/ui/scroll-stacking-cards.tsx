import { useRef, type ReactNode } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'motion/react';

// Scroll-dealt motion adapted from Aakash Mehra's supplied Project Deck.
const entrancePortion = .72;
const activeArrival = .7;
const clampProgress = (value: number) => Math.min(1, Math.max(0, value));

function ease(value: number) {
  const t = clampProgress(value);
  return t * t * (3 - 2 * t);
}

function arrival(index: number, progress: number, count: number) {
  if (index === 0) return 1;
  return ease((progress * (count - 1) - (index - 1)) / entrancePortion);
}

export function activeStackedCard(progress: number, count: number) {
  const current = Math.min(count - 1, Math.floor(Math.max(0, progress) * (count - 1)));
  const next = Math.min(count - 1, current + 1);
  return arrival(next, progress, count) >= activeArrival ? next : current;
}

export function settledStackProgress(index: number, count: number) {
  if (index === 0) return 0;
  const pause = (1 - entrancePortion) / 2;
  return (index - 1 + entrancePortion + pause) / (count - 1);
}

type StackingCardProps = {
  index: number;
  count: number;
  progress: MotionValue<number>;
  current: boolean;
  children: ReactNode;
};

export function ScrollStackingCard({ index, count, progress, current, children }: StackingCardProps) {
  const frame = useTransform(progress, (value) => {
    const entered = arrival(index, value, count);
    let covered = 0;
    for (let next = index + 1; next < count; next++) covered += arrival(next, value, count);
    return { remaining: 1 - entered, covered, depth: Math.min(3, covered) };
  });
  const transform = useTransform(frame, ({ remaining, depth }) => {
    const lift = remaining * 94;
    const retreat = depth * 16;
    const tilt = -remaining * 30 + depth * 4;
    const scale = 1 - remaining * .1 - depth * .045;
    return `translate3d(0, calc(${lift}svh - ${retreat}px), 0) rotateX(${tilt}deg) scale(${scale})`;
  });
  const dim = useTransform(frame, ({ remaining, depth }) => remaining * .2 + depth * .14);
  const visibility = useTransform(frame, ({ remaining, covered }) =>
    remaining < 1 && covered < 4 ? 'visible' as const : 'hidden' as const,
  );

  return (
    <motion.div
      className="scroll-stacking-card"
      aria-hidden={!current}
      style={{
        zIndex: index + 1, transform, visibility,
        pointerEvents: current ? 'auto' : 'none',
      }}
    >
      {children}
      <motion.div className="scroll-stacking-shade" style={{ opacity: dim }} aria-hidden="true" />
    </motion.div>
  );
}

export function ScrollRevealCard({ children, stageRef }: {
  children: ReactNode;
  stageRef: (element: HTMLDivElement | null) => void;
}) {
  const target = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ target, offset: ['start end', 'end start'] });
  const transform = useTransform(scrollYProgress, (progress) => {
    const entering = 1 - ease(progress / .18);
    const leaving = ease((progress - .82) / .18);
    const y = entering * 28 - leaving * 18;
    const tilt = entering * -7 + leaving * 4;
    const scale = 1 - (entering + leaving) * .02;
    return `perspective(1800px) translate3d(0, ${y}px, 0) rotateX(${tilt}deg) scale(${scale})`;
  });

  return (
    <div ref={(element) => {
      target.current = element;
      stageRef(element);
    }}>
      <motion.div className="scroll-reveal-card" style={{ transform }}>
        {children}
      </motion.div>
    </div>
  );
}
