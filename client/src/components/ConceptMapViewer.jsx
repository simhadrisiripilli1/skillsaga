import { useMemo, useRef, useState } from 'react';
import { Badge, Button, Card } from './ui/index.js';

function layoutNodes(nodes) {
  const cx = 420;
  const cy = 260;
  const placed = new Map();

  const cores = nodes.filter((n) => n.kind === 'core');
  const topics = nodes.filter((n) => n.kind === 'topic');
  const others = nodes.filter((n) => n.kind !== 'core' && n.kind !== 'topic');

  if (cores.length > 0) {
    placed.set(cores[0].id, { ...cores[0], x: cx, y: cy });
    cores.slice(1).forEach((n, i) => {
      placed.set(n.id, { ...n, x: cx + (i + 1) * 140, y: cy });
    });
  } else if (topics.length > 0) {
    const first = topics.shift();
    placed.set(first.id, { ...first, x: cx, y: cy });
  }

  topics.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, topics.length) - Math.PI / 2;
    placed.set(n.id, {
      ...n,
      x: cx + Math.cos(angle) * 170,
      y: cy + Math.sin(angle) * 135,
    });
  });

  others.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, others.length) - Math.PI / 4;
    placed.set(n.id, {
      ...n,
      x: cx + Math.cos(angle) * 295,
      y: cy + Math.sin(angle) * 205,
    });
  });

  return placed;
}

export function ConceptMapViewer({ visualMap, onRegenerate, regenerating }) {
  const [view, setView] = useState('map'); // map | flowchart | scenes
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const nodes = visualMap?.nodes || [];
  const edges = visualMap?.edges || [];
  const placed = useMemo(() => layoutNodes(nodes), [nodes]);
  const selectedNode =
    (selectedNodeId && placed.get(selectedNodeId)) ||
    nodes.find((n) => n.kind === 'core') ||
    nodes[0] ||
    null;

  function onPointerDown(e) {
    if (e.target.closest('button, [data-node="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  }

  function onPointerUp() {
    dragRef.current.active = false;
  }

  function handleWheel(e) {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.max(0.55, Math.min(2.1, Number((z + delta).toFixed(2)))));
  }

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  if (!visualMap) return null;

  const nodeColor = (kind) => {
    if (kind === 'core') return { bg: 'var(--primary)', fg: 'var(--primary-text)' };
    if (kind === 'topic') return { bg: 'var(--accent-soft)', fg: 'var(--text)' };
    if (kind === 'example') return { bg: 'var(--warning-bg)', fg: 'var(--warning)' };
    return { bg: 'var(--surface)', fg: 'var(--text)' };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Visual learning views">
          {[
            { id: 'map', label: 'Concept map' },
            { id: 'flowchart', label: 'Flowchart' },
            { id: 'scenes', label: 'Visual scenes' },
          ].map((tab) => (
            <Button
              key={tab.id}
              variant={view === tab.id ? 'primary' : 'secondary'}
              size="sm"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() => setView(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={onRegenerate}
          disabled={regenerating}
        >
          {regenerating ? 'Regenerating…' : '↻ Regenerate visuals'}
        </Button>
      </div>

      {view === 'map' && (
        <div className="grid gap-4 lg:grid-cols-12 items-start">
          <Card className="lg:col-span-8 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Drag to pan · Scroll or use buttons to zoom · Click any node
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
                  aria-label="Zoom out"
                >
                  −
                </Button>
                <span className="text-xs font-bold w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setZoom((z) => Math.min(2.1, Number((z + 0.15).toFixed(2))))}
                  aria-label="Zoom in"
                >
                  +
                </Button>
                <Button variant="ghost" size="sm" onClick={resetView}>
                  Reset
                </Button>
              </div>
            </div>

            <div
              className="relative w-full overflow-hidden rounded-xl border select-none touch-none"
              style={{
                height: 440,
                backgroundColor: 'var(--surface-alt)',
                borderColor: 'var(--border)',
                cursor: dragRef.current.active ? 'grabbing' : 'grab',
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={handleWheel}
            >
              <svg
                viewBox="0 0 840 520"
                className="w-full h-full"
                role="img"
                aria-label={`Interactive concept map for ${visualMap.title}`}
              >
                <g transform={`translate(${pan.x}, ${pan.y}) translate(420, 260) scale(${zoom}) translate(-420, -260)`}>
                  {/* Connecting edges */}
                  {edges.map((edge, idx) => {
                    const from = placed.get(edge.from);
                    const to = placed.get(edge.to);
                    if (!from || !to) return null;
                    const mx = (from.x + to.x) / 2;
                    const my = (from.y + to.y) / 2;
                    return (
                      <g key={`${edge.from}-${edge.to}-${idx}`}>
                        <line
                          x1={from.x}
                          y1={from.y}
                          x2={to.x}
                          y2={to.y}
                          stroke="var(--border)"
                          strokeWidth="2"
                          opacity="0.6"
                        />
                        {edge.label && (
                          <text
                            x={mx}
                            y={my - 4}
                            textAnchor="middle"
                            fontSize="9"
                            fill="var(--text-muted)"
                            fontWeight="600"
                          >
                            {edge.label.slice(0, 18)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Concept nodes */}
                  {Array.from(placed.values()).map((node) => {
                    const c = nodeColor(node.kind);
                    const isActive = selectedNode?.id === node.id;
                    const w = Math.max(106, Math.min(168, node.label.length * 7.5 + 26));
                    const h = node.kind === 'core' ? 46 : 38;
                    return (
                      <g
                        key={node.id}
                        data-node="true"
                        role="button"
                        tabIndex={0}
                        aria-label={`${node.label}. Click for explanation.`}
                        onClick={() => setSelectedNodeId(node.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedNodeId(node.id);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={node.x - w / 2}
                          y={node.y - h / 2}
                          width={w}
                          height={h}
                          rx={node.kind === 'core' ? 22 : 12}
                          fill={c.bg}
                          stroke={isActive ? 'var(--accent)' : 'var(--border)'}
                          strokeWidth={isActive ? 3.5 : 2}
                        />
                        <text
                          x={node.x}
                          y={node.y + 4}
                          textAnchor="middle"
                          fontSize={node.kind === 'core' ? '12' : '11'}
                          fontWeight="700"
                          fill={c.fg}
                        >
                          {node.label.length > 21 ? `${node.label.slice(0, 21)}…` : node.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </Card>

          {/* Clicked concept details */}
          <Card className="lg:col-span-4 space-y-3">
            {selectedNode ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={selectedNode.kind === 'core' ? 'primary' : 'accent'}>
                    {selectedNode.kind}
                  </Badge>
                  {selectedNode.sourcePage && (
                    <Badge tone="neutral">Page {selectedNode.sourcePage}</Badge>
                  )}
                </div>
                <h3 className="text-lg font-bold">{selectedNode.label}</h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {selectedNode.explanation}
                </p>
              </>
            ) : (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Click any node on the map to read its grounded explanation.
              </p>
            )}
          </Card>
        </div>
      )}

      {view === 'flowchart' && (
        <Card className="space-y-4">
          <h3 className="text-lg font-bold">{visualMap.title} — Process flow</h3>
          <ol className="space-y-3">
            {(visualMap.flowchart || []).map((step, idx, arr) => (
              <li key={step.step} className="flex flex-col items-stretch gap-2">
                <div
                  className="p-4 rounded-xl border flex items-start gap-3"
                  style={{
                    backgroundColor: 'var(--surface-alt)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <span
                    className="w-7 h-7 rounded-full shrink-0 text-xs font-extrabold flex items-center justify-center"
                    style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-text)' }}
                  >
                    {step.step}
                  </span>
                  <div className="space-y-0.5">
                    <h4 className="font-bold text-sm sm:text-base">{step.title}</h4>
                    <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      {step.detail}
                    </p>
                  </div>
                </div>
                {idx < arr.length - 1 && (
                  <div className="text-center font-bold text-sm" style={{ color: 'var(--accent)' }} aria-hidden="true">
                    ↓
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      {view === 'scenes' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(visualMap.visualScenes || []).map((scene) => (
            <Card key={scene.sceneNumber} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-3xl" aria-hidden="true">
                  {scene.emoji || '💡'}
                </span>
                <Badge tone="neutral">Scene {scene.sceneNumber}</Badge>
              </div>
              <h4 className="font-bold text-base">{scene.title}</h4>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {scene.caption}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
