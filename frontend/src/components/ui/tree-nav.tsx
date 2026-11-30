import { useLayoutEffect, useState } from 'react';
import { NavLink, matchPath, useLocation } from 'react-router-dom';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

interface TreeNavProps {
  items: { to: string; label: string; end?: boolean }[];
  onSelect?: () => void;
}

const rowHeight = 44;
const gap = 2;
const spring = { type: 'spring', visualDuration: 0.22, bounce: 0 } as const;
const centerOf = (index: number) => rowHeight / 2 + index * (rowHeight + gap);

export function TreeNav({ items, onSelect }: TreeNavProps) {
  const { pathname } = useLocation();
  const current = items.findIndex((item) => matchPath({ path: item.to, end: item.end ?? false }, pathname));
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const marked = hovered ?? focused ?? current;
  const reduced = useReducedMotion();
  const center = useMotionValue(centerOf(Math.max(0, current)));
  const pillY = useTransform(center, (value) => value - rowHeight / 2);
  const markerY = useTransform(center, (value) => value - 3.5);
  const railEnd = centerOf(Math.max(0, items.length - 1));
  const scaleY = useTransform(center, (value) => value / railEnd);

  useLayoutEffect(() => {
    if (marked < 0) return;
    const target = centerOf(marked);
    if (reduced) {
      center.jump(target);
      return;
    }
    const animation = animate(center, target, spring);
    return () => animation.stop();
  }, [center, marked, reduced]);

  return (
    <div className="relative" onPointerLeave={() => setHovered(null)}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute left-[10px] top-0 w-px bg-[#d8dfd5]" style={{ height: railEnd }} />
        <span className="absolute left-[8.5px] h-1 w-1 rounded-full bg-[#bdcbb9]" style={{ top: railEnd - 2 }} />
        {marked >= 0 && <>
          <motion.span className="absolute left-[10px] top-0 w-px origin-top bg-brand-600" style={{ height: railEnd, scaleY }} />
          <motion.span className="absolute left-[7px] top-0 h-[7px] w-[7px] rounded-[1px] bg-brand-700" style={{ y: markerY, rotate: 45 }} />
          <motion.span className="absolute inset-x-0 left-6 top-0 rounded-lg bg-[#e9f0e5]" style={{ height: rowHeight, y: pillY }} />
        </>}
      </div>
      <ul className="relative flex flex-col pl-6" style={{ gap }}>
        {items.map((item, index) => (
          <li key={item.to} onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHovered(index); }}>
            <NavLink to={item.to} end={item.end} onClick={onSelect}
              onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocused(index); }}
              onBlur={() => setFocused(null)}
              style={{ height: rowHeight }}
              className={({ isActive }) => `flex items-center rounded-lg px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 ${isActive ? 'font-semibold text-brand-800' : 'text-ink-600 hover:text-brand-800'}`}>
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
