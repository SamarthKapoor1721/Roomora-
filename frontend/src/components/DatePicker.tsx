import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from './Icon';
import './DatePicker.css';

type Props = {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  autoComplete?: string;
  id?: string;
  'aria-label'?: string;
};

function iso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parse(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T12:00:00');
  return Number.isNaN(date.getTime()) || iso(date) !== value ? null : date;
}

const monthNames = Array.from({ length: 12 }, (_, month) => new Date(2024, month, 1).toLocaleDateString('en', { month: 'long' }));

export default function DatePicker({ value, onChange, min, max, required, disabled, className = '', autoComplete, id, 'aria-label': label }: Props) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => parse(value) ?? parse(max) ?? new Date());
  const [position, setPosition] = useState({ top: 0, left: 0, width: 320 });
  const today = iso(new Date());
  const allowed = (date: string) => (!min || date >= min) && (!max || date <= max);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const choose = (date: string) => { onChange(date); close(); };

  useLayoutEffect(() => {
    if (!open) return;
    popup.current?.showPopover?.();
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(320, window.innerWidth - 24);
      const height = popup.current?.offsetHeight ?? 390;
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - height - 8),
        width,
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const frame = requestAnimationFrame(() => {
      const selected = popup.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]:not(:disabled)');
      (selected ?? popup.current?.querySelector<HTMLButtonElement>('.roomora-date-day:not(:disabled)'))?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const changeMonth = (offset: number) => setView(new Date(view.getFullYear(), view.getMonth() + offset, 1, 12));
  const monthAllowed = (offset: number) => {
    const first = new Date(view.getFullYear(), view.getMonth() + offset, 1, 12);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    return (!max || iso(first) <= max) && (!min || iso(last) >= min);
  };
  const selectYear = (year: number) => {
    const next = new Date(year, view.getMonth(), 1, 12);
    const lower = parse(min);
    const upper = parse(max);
    setView(lower && next < new Date(lower.getFullYear(), lower.getMonth(), 1, 12) ? lower : upper && next > upper ? upper : next);
  };
  const firstYear = parse(min)?.getFullYear() ?? Math.min(1900, view.getFullYear());
  const lastYear = parse(max)?.getFullYear() ?? Math.max(new Date().getFullYear() + 30, view.getFullYear());
  const start = new Date(view.getFullYear(), view.getMonth(), 1, 12);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const days = Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12));
  const keyboard = (event: KeyboardEvent<HTMLButtonElement>, date: Date) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
    if (!allowed(iso(next))) return;
    setView(new Date(next.getFullYear(), next.getMonth(), 1, 12));
    requestAnimationFrame(() => popup.current?.querySelector<HTMLButtonElement>(`[data-date="${iso(next)}"]`)?.focus());
  };

  return <div ref={root} className="roomora-date-field">
    <button ref={trigger} id={id} type="button" disabled={disabled} className={`input roomora-date-trigger ${className}`} aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={uid} onClick={() => { setView(parse(value) ?? parse(max) ?? new Date()); setOpen(!open); }}>
      <span className={value ? '' : 'roomora-date-placeholder'}>{parse(value)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) ?? 'Select a date'}</span>
      <Icon name="calendar" size={18} />
    </button>
    <input type="date" value={value} min={min} max={max} required={required} disabled={disabled} autoComplete={autoComplete} className="roomora-date-validation" tabIndex={-1} aria-hidden="true" onChange={(event) => onChange(event.target.value)} onInvalid={(event) => { event.preventDefault(); setView(parse(value) ?? parse(max) ?? new Date()); setOpen(true); trigger.current?.focus(); }} />
    {open && <div ref={popup} id={uid} {...{ popover: 'manual' }} role="dialog" aria-label="Choose a date" className="roomora-date-calendar" style={position} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }}>
      <div className="roomora-date-heading"><span>Choose a date</span><button type="button" onClick={close} aria-label="Close calendar"><Icon name="x" size={16} /></button></div>
      <div className="roomora-date-navigation">
        <button type="button" aria-label="Previous month" disabled={!monthAllowed(-1)} onClick={() => changeMonth(-1)}><Icon name="chevronLeft" size={17} /></button>
        <select aria-label="Month" value={view.getMonth()} onChange={(event) => setView(new Date(view.getFullYear(), Number(event.target.value), 1, 12))}>{monthNames.map((month, index) => <option key={month} value={index} disabled={(!max || iso(new Date(view.getFullYear(), index, 1, 12)) <= max) && (!min || iso(new Date(view.getFullYear(), index + 1, 0, 12)) >= min) ? undefined : true}>{month}</option>)}</select>
        <select aria-label="Year" value={view.getFullYear()} onChange={(event) => selectYear(Number(event.target.value))}>{Array.from({ length: Math.max(1, lastYear - firstYear + 1) }, (_, index) => firstYear + index).map((year) => <option key={year}>{year}</option>)}</select>
        <button type="button" aria-label="Next month" disabled={!monthAllowed(1)} onClick={() => changeMonth(1)}><Icon name="chevronRight" size={17} /></button>
      </div>
      <div role="grid" aria-label={view.toLocaleDateString('en', { month: 'long', year: 'numeric' })} className="roomora-date-grid">
        <div role="row" className="roomora-date-week">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((day) => <span role="columnheader" key={day}>{day}</span>)}</div>
        {Array.from({ length: 6 }, (_, week) => <div role="row" key={week} className="roomora-date-week">{days.slice(week * 7, week * 7 + 7).map((date) => {
          const dateValue = iso(date);
          return <button type="button" role="gridcell" aria-selected={value === dateValue} aria-current={today === dateValue ? 'date' : undefined} aria-label={date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} data-date={dateValue} key={dateValue} disabled={!allowed(dateValue)} className={`roomora-date-day ${date.getMonth() !== view.getMonth() ? 'roomora-date-muted' : ''}`} onKeyDown={(event) => keyboard(event, date)} onClick={() => choose(dateValue)}>{date.getDate()}</button>;
        })}</div>)}
      </div>
      <div className="roomora-date-footer"><button type="button" onClick={() => choose('')}>Clear</button><button type="button" disabled={!allowed(today)} onClick={() => choose(today)}>Today</button></div>
    </div>}
  </div>;
}
