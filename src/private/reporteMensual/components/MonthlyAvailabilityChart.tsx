import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { chartRows, dayText, formatPercent, seriesKey, zoomScales } from '../monthlyExplorer.ts';
import type { DayState, Series } from '../monthlyExplorer.ts';

/** Fixed categorical order shared with the PDF report. Never reordered by value. */
const COLORS = ['#374E55', '#DF8F44', '#00A1D5', '#B24745', '#79AF97', '#6A6599', '#80796B'];
/** Past seven lines the hue repeats, so the stroke changes: identity is color + dash. */
const DASHES = [undefined, '7 4', '2 3'];
export const seriesColor = (index: number, muted = false, name = '') => {
  if (muted) return '#93a1b1';
  return /\bdrt\b.*telefon[ií]a/i.test(name)
    ? '#C0267A'
    : COLORS[index % COLORS.length];
};
export const seriesDash = (index: number) => DASHES[Math.floor(index / COLORS.length) % DASHES.length];

/** Plot geometry: needed to turn the pointer's height into a % and find the nearest line. */
const MARGIN = { top: 26, right: 16, bottom: 4, left: 0 };
const Y_AXIS_WIDTH = 60;
const X_AXIS_HEIGHT = 46;

/** Short swatch used by the ranking, tooltip and table. */
export function Swatch({ index, muted = false, name = '' }: { index: number; muted?: boolean; name?: string }) {
  return <svg className="omx-swatch" width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
    <line x1="1" x2="25" y1="6" y2="6" stroke={seriesColor(index, muted, name)} strokeWidth="2" strokeDasharray={seriesDash(index)} />
  </svg>;
}

/** Daily availability of each series with Recharts; a null day breaks the line. */
/** `link`: optional link shown at the top right of the heading, above the actions (not in the enlarged dialog). */
export function MonthlyAvailabilityChart({ series, states, monthLabel, label, heading, link }: { series: Series[]; states: DayState[]; monthLabel: string; label: string; heading: ReactNode; link?: ReactNode }) {
  const days = states.length;
  const data = useMemo(() => chartRows(series, days), [series, days]);
  const scales = useMemo(() => zoomScales(series), [series]);
  const [stepsOut, setStepsOut] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (expanded && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [expanded]);
  const scaleIndex = Math.max(0, scales.length - 1 - stepsOut);
  const scale = scales[scaleIndex];
  // Five percent of the visible range leaves room above the 100% line and its hover marker.
  const yMax = 100 + (100 - scale.lower) * 0.05;
  const [selected, setSelected] = useState<number | null | undefined>(undefined);
  const [hoveredLegend, setHoveredLegend] = useState<number | null>(null);
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const [pointerY, setPointerY] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setSelected(undefined); setHoveredLegend(null); setHoverDay(null); setStepsOut(0); }, [series]);
  const ranked = useMemo(() => series.map((item, index) => ({ item, index }))
    .sort((a, b) => (a.item.monthly ?? Infinity) - (b.item.monthly ?? Infinity) || a.item.name.localeCompare(b.item.name, 'es')), [series]);
  const defaultFocus = ranked.find(entry => entry.item.monthly !== null)?.index ?? null;
  const hasGap = series.some(item => item.points.some((point, index) => point.value === null && point.state !== 'futuro'
    && item.points.slice(0, index).some(previous => previous.value !== null)
    && item.points.slice(index + 1).some(next => next.value !== null)));

  const future = states.map((s, i) => s === 'futuro' ? i + 1 : 0).filter(Boolean);
  const current = states.findIndex(s => s === 'en_curso') + 1;
  const tickText = (v: number) => `${v.toFixed(scale.decimals)}%`;

  /** The % under the pointer, from the plot's own geometry (same margins and axis sizes passed to Recharts). */
  const pointerValue = (() => {
    const height = box.current?.clientHeight;
    if (pointerY === null || !height) return null;
    const top = MARGIN.top, bottom = height - MARGIN.bottom - X_AXIS_HEIGHT;
    const ratio = Math.min(1, Math.max(0, (pointerY - top) / (bottom - top)));
    return yMax - ratio * (yMax - scale.lower);
  })();
  /** Line under focus: the legend's choice, otherwise the line nearest to the pointer on the hovered day. */
  const nearest = (() => {
    if (hoverDay === null || pointerValue === null) return null;
    let best: number | null = null, distance = Infinity;
    series.forEach((s, i) => {
      const v = s.points[hoverDay - 1]?.value;
      if (v === null || v === undefined) return;
      const d = Math.abs(v / 1000 - pointerValue);
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  })();
  const active = hoveredLegend ?? nearest ?? (selected === undefined ? defaultFocus : selected);

  function move(event: PointerEvent<HTMLDivElement>) {
    setPointerY(event.clientY - event.currentTarget.getBoundingClientRect().top);
  }

  function TooltipBody({ active: shown, label: day }: { active?: boolean; label?: unknown }) {
    if (!shown || typeof day !== 'number') return null;
    const state = states[day - 1];
    const values = series.map((s, i) => ({ s, i, v: s.points[day - 1]?.value ?? null }));
    const main = active !== null ? values.find(x => x.i === active) : undefined;
    const others = values.filter(x => x !== main).sort((a, b) => (a.v ?? Infinity) - (b.v ?? Infinity) || a.s.name.localeCompare(b.s.name, 'es'));
    return <div className="omx-tooltip">
      <span className="omx-tooltip-day">Día {day} de {monthLabel}{state === 'en_curso' ? ' · en curso (parcial)' : ''}</span>
      {state === 'futuro' ? <span>Aún no transcurre</span> : <>
        {main && <span className="omx-tooltip-row is-main"><Swatch index={main.i} muted={active !== main.i} name={main.s.name} /><b>{main.s.name}</b><strong>{dayText(main.s.points[day - 1])}</strong></span>}
        {others.map(x => <span key={x.i} className="omx-tooltip-row"><Swatch index={x.i} muted={active !== x.i} name={x.s.name} /><b>{x.s.name}</b><strong>{formatPercent(x.v)}</strong></span>)}
      </>}
    </div>;
  }

  const content = <div className="omx-chart">
    <div className="omx-chart-heading"><div>{heading}</div>
      <div className="omx-chart-actions">{link && !expanded && <div className="omx-chart-link">{link}</div>}<div className="omx-scale" role="group" aria-label="Escala del eje vertical">
        <span>Escala: <strong>{scale.lower.toFixed(scale.decimals)}–100%</strong></span>
        <button type="button" aria-label="Acercar gráfica" title={scaleIndex === scales.length - 1 ? 'Límite: todos los datos ya están visibles en el mayor zoom' : 'Acercar gráfica'}
          disabled={scaleIndex === scales.length - 1} onClick={() => setStepsOut(value => Math.max(0, value - 1))}><ZoomIn size={17} aria-hidden="true" /></button>
        <button type="button" aria-label="Alejar gráfica" title="Alejar gráfica"
          disabled={scaleIndex === 0} onClick={() => setStepsOut(value => Math.min(scales.length - 1, value + 1))}><ZoomOut size={17} aria-hidden="true" /></button>
      </div>
        {expanded ? <button type="button" className="omx-expand" onClick={() => dialog.current?.close()}><X size={16} aria-hidden="true" />Cerrar</button>
          : <button ref={expandButton} type="button" className="omx-expand" onClick={() => setExpanded(true)}><Maximize2 size={16} aria-hidden="true" />Ampliar gráfica</button>}
      </div>
    </div>
    <div className="omx-chart-layout">
    <div className={`omx-chart-box${scale.zoomed ? ' is-zoomed' : ''}`} ref={box} role="img"
      aria-label={`${label}. Gráfica de líneas con ${series.length} series, eje vertical de ${tickText(scale.lower)} a 100%. La tabla inferior contiene los mismos valores.`}
      onPointerMove={move} onPointerLeave={() => { setPointerY(null); setHoverDay(null); }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 340 }}>
        <LineChart data={data} margin={MARGIN}
          onMouseMove={state => setHoverDay(typeof state.activeLabel === 'number' ? state.activeLabel : state.activeLabel ? Number(state.activeLabel) : null)}
          onMouseLeave={() => setHoverDay(null)}>
          {future.length > 0 && <ReferenceArea x1={future[0] - 0.5} x2={future[future.length - 1] + 0.5} fill="#eef1f4" fillOpacity={1}
            label={future.length > 3 ? { value: 'Aún no transcurre', position: 'insideTop', fill: '#6b7685', fontSize: 11, dy: -18 } : undefined} />}
          {current > 0 && <ReferenceArea x1={current - 0.5} x2={current + 0.5} fill="#fff1c7" fillOpacity={1}
            label={{ value: 'En curso', position: 'insideTop', fill: '#6b5400', fontSize: 11, fontWeight: 600, dy: -18 }} />}
          <CartesianGrid vertical={false} stroke="#e6e9ee" />
          <XAxis dataKey="day" type="number" domain={[0.5, days + 0.5]} ticks={states.map((_, i) => i + 1)} interval="preserveStartEnd" minTickGap={6}
            tick={{ fontSize: 11, fill: '#6b7685' }} tickLine={{ stroke: '#c4cbd4' }} axisLine={{ stroke: '#c4cbd4' }} height={X_AXIS_HEIGHT}
            label={{ value: `Días de ${monthLabel}`, position: 'insideBottom', offset: 0, fontSize: 12, fill: '#6b7685' }} />
          <YAxis type="number" domain={[scale.lower, yMax]} ticks={scale.ticks} allowDataOverflow tickFormatter={tickText} width={Y_AXIS_WIDTH}
            tick={{ fontSize: 11, fill: '#6b7685' }} tickLine={false} axisLine={{ stroke: '#c4cbd4' }} />
          <Tooltip content={TooltipBody} cursor={{ stroke: '#8995a3', strokeDasharray: '3 3' }} isAnimationActive={false}
            allowEscapeViewBox={{ x: false, y: true }} wrapperStyle={{ zIndex: 5, outline: 'none' }} />
          {series.map((s, i) => <Line key={s.key} type="linear" dataKey={seriesKey(i)} name={s.name} connectNulls={false} isAnimationActive={false}
            stroke={seriesColor(i, active !== i, s.name)} strokeDasharray={seriesDash(i)} strokeWidth={active === i ? 3 : 2}
            strokeOpacity={active === i ? 1 : 0.75} dot={false} activeDot={{ r: 5 }} />)}
        </LineChart>
      </ResponsiveContainer>
      {scale.zoomed && <svg className="omx-axis-break" width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"
        style={{ left: MARGIN.left + Y_AXIS_WIDTH - 8, bottom: MARGIN.bottom + X_AXIS_HEIGHT - 6 }}>
        <path d="M0 4 L4 1 L8 4 L12 1 L16 4 M0 11 L4 8 L8 11 L12 8 L16 11" fill="none" stroke="#6b7685" strokeWidth="1.5" />
      </svg>}
    </div>
    <aside className="omx-ranking" aria-label="Disponibilidad mensual por serie, de menor a mayor">
      <h3>{series.length === 1 ? 'Disponibilidad mensual' : 'De menor a mayor disponibilidad'}</h3>
      <ol>{ranked.map(({ item, index }) => {
        const color = seriesColor(index, false, item.name);
        const focused = active === index;
        return <li key={item.key}>
        <button type="button" aria-pressed={focused}
          style={focused ? { backgroundColor: `color-mix(in srgb, ${color} 14%, white)`, borderColor: `color-mix(in srgb, ${color} 45%, white)` } : undefined}
          onPointerEnter={() => setHoveredLegend(index)} onPointerLeave={() => setHoveredLegend(null)}
          onFocus={() => setHoveredLegend(index)} onBlur={() => setHoveredLegend(null)}
          onClick={() => setSelected(value => (value === undefined ? defaultFocus : value) === index ? null : index)}>
          <Swatch index={index} muted={!focused} name={item.name} /><span className="omx-ranking-name" style={focused ? { color } : undefined}>{item.name}</span>
          <strong style={focused ? { color } : undefined}>{item.monthly === null ? 's/d' : formatPercent(item.monthly)}</strong>
        </button>
      </li>})}</ol>
    </aside>
    </div>
    <ul className="omx-legend omx-chart-notes" aria-label="Cómo leer la gráfica">
      {hasGap && <li><span className="omx-note-gap" aria-hidden="true" />Línea interrumpida: día sin datos (no equivale a 0%)</li>}
      {current > 0 && <li>Día en curso: valor parcial</li>}
      {future.length > 0 && <li><span className="omx-note-future" aria-hidden="true" />Zona gris: días que aún no transcurren</li>}
    </ul>
  </div>;
  return expanded ? <dialog ref={dialog} className="omx-chart-dialog" aria-label={`Gráfica ampliada: ${label}`}
    onClose={() => { setExpanded(false); window.requestAnimationFrame(() => expandButton.current?.focus()); }}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>{content}</dialog> : content;
}
