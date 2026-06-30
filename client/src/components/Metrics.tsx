export interface Metric {
  value: string;
  label: string;
}

export function Metrics({ items, columns }: { items: Metric[]; columns?: number }) {
  const style = columns ? { gridTemplateColumns: `repeat(${columns}, 1fr)` } : undefined;
  return (
    <div className="metrics" style={style}>
      {items.map((m) => (
        <div className="metric" key={m.label}>
          <div className="v">{m.value}</div>
          <div className="l">{m.label}</div>
        </div>
      ))}
    </div>
  );
}
