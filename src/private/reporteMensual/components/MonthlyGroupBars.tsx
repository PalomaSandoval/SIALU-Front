import type { Report } from './OrionMonthlyAvailability.tsx';
import { seriesColor } from './MonthlyAvailabilityChart.tsx';
import { areaName, groupName, FULL_SCALE, scaleForPercentages } from '../monthlyExplorer.ts';
import type { View } from '../monthlyExplorer.ts';

type Bar = { key: string | number; label: string; value: string | null; color: string };
type Panel = { key: string | number; title: string; subtitle: string; color?: string; bars: Bar[]; empty: string };

/**
 * Monthly availability as horizontal bars, from the stored values (the same ones of the PDF's area panels).
 * It follows the page's view: all areas → one panel per area with its groups (as the PDF);
 * an area → that area's groups; a group → its nodes (or the chosen node).
 * Bar colors are those of the line chart's series at the same level.
 */
export function MonthlyGroupBars({ report, view }: { report: Report; view?: View }) {
  const areas = report.resumen.filter(row => row.nivel === 'AREA');
  const groups = report.resumen.filter(row => row.nivel === 'GRUPO');
  const level = view?.level ?? 'areas';
  const area = level === 'areas' ? undefined : areas.find(row => row.area === view!.context.area);
  const group = level === 'nodos' ? groups.find(row => row.area === view!.context.area && row.grupo === view!.context.group) : undefined;

  let title: string;
  let panels: Panel[];
  if (level === 'nodos' && area && group) {
    const nodes = report.nodos.filter(n => n.area === group.area && n.grupo === group.grupo);
    const shown = view!.context.node === undefined ? nodes : nodes.filter(n => n.node_id === view!.context.node);
    title = view!.context.node === undefined ? `Disponibilidad mensual de los nodos de ${groupName(group.grupo)}` : 'Disponibilidad mensual del nodo';
    panels = [{
      key: group.orden, title: `${areaName(area.area)} › ${groupName(group.grupo)}`, subtitle: `Grupo: ${percent(group.disponibilidad)}`,
      bars: shown.map((n, i) => ({ key: n.node_id, label: n.nombre ?? `Nodo #${n.node_id}`, value: n.disponibilidad, color: seriesColor(i, false, n.nombre ?? '') })),
      empty: 'Este grupo no tiene nodos en este cálculo.',
    }];
  } else if (level === 'grupos' && area) {
    title = `Disponibilidad mensual de los grupos de ${areaName(area.area)}`;
    panels = [{
      key: area.orden, title: areaName(area.area), subtitle: `Área: ${percent(area.disponibilidad)}`,
      bars: groups.filter(g => g.area === area.area).map((g, i) => ({ key: g.orden, label: groupName(g.grupo), value: g.disponibilidad, color: seriesColor(i, false, groupName(g.grupo)) })),
      empty: 'Sin grupos en este cálculo.',
    }];
  } else {
    title = 'Disponibilidad mensual de los grupos, por área';
    panels = areas.map((a, index) => {
      const color = seriesColor(index, false, areaName(a.area));
      return {
        key: a.orden, title: areaName(a.area), subtitle: `Área: ${percent(a.disponibilidad)}`, color,
        bars: groups.filter(g => g.area === a.area).map(g => ({ key: g.orden, label: groupName(g.grupo), value: g.disponibilidad, color })),
        empty: 'Sin grupos en este cálculo.',
      };
    });
  }
  if (panels.length === 0) return null;

  // One scale for every visible bar, so panels can be compared.
  const scale = scaleForPercentages(panels.flatMap(p => p.bars.flatMap(bar => bar.value === null ? [] : [Number(bar.value)]))) ?? FULL_SCALE;
  const position = (value: number) => `${Math.max(0, Math.min(100, (value - scale.lower) / (100 - scale.lower) * 100))}%`;
  const tickText = (value: number) => `${value.toFixed(scale.decimals)}%`;

  return <section className="omd-group-charts" aria-labelledby="omd-group-charts-title">
    <h2 id="omd-group-charts-title">{title}</h2>
    <div className={`omd-group-chart-grid${panels.length === 1 ? ' is-single' : ''}`}>
      {panels.map(panel => <figure className="omd-group-chart" key={panel.key}>
        <figcaption><strong style={panel.color ? { color: panel.color } : undefined}>{panel.title}</strong><span>{panel.subtitle}</span></figcaption>
        {panel.bars.length ? <ul>
          {panel.bars.map(bar => <li key={bar.key}>
            <span className="omd-group-label" title={bar.label}>{bar.label}</span>
            <div className="omd-group-plot" role="img" aria-label={`${bar.label}: ${percent(bar.value)}`}>
              {scale.ticks.map(tick => <span className="omd-group-gridline" key={tick} style={{ left: position(tick) }} aria-hidden="true" />)}
              {bar.value === null
                ? <span className="omd-group-no-data">Sin datos</span>
                : <span className="omd-group-bar" style={{ width: position(Number(bar.value)), backgroundColor: bar.color }} />}
            </div>
            <strong className="omd-group-value">{percent(bar.value)}</strong>
          </li>)}
        </ul> : <p className="omd-group-empty">{panel.empty}</p>}
        <div className="omd-group-axis" aria-label={`Escala de ${tickText(scale.lower)} a 100%`}>
          <span aria-hidden="true" /><div><span>{tickText(scale.lower)}</span><span>100%</span></div><span aria-hidden="true" />
        </div>
      </figure>)}
    </div>
  </section>;
}

const percent = (value: string | null) => value === null ? 'Sin datos' : `${value}%`;
