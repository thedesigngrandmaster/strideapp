import type { Citation } from "@/lib/types";

function short(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * A grounded source map: the question in the middle and the exact cited pages
 * around it. It is generated from the retrieval result, not from an image model.
 */
export function ConceptMap({
  question,
  citations,
}: {
  question: string;
  citations: Citation[];
}) {
  const nodes = citations.slice(0, 3);
  const positions = [
    { x: 22, y: 18, width: 210, height: 92 },
    { x: 328, y: 18, width: 210, height: 92 },
    { x: 175, y: 152, width: 210, height: 92 },
  ];
  const center = { x: 220, y: 100, width: 120, height: 58 };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-muted/25 p-1">
      <svg
        viewBox="0 0 560 260"
        role="img"
        aria-label="Concept map showing the question and its cited pages"
        className="w-full"
      >
        <defs>
          <marker
            id="stride-map-arrow"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 z" fill="var(--primary)" opacity="0.55" />
          </marker>
        </defs>

        {nodes.map((citation, index) => {
          const position = positions[index] ?? positions[positions.length - 1];
          return (
            <line
              key={`line-${citation.chunkId}`}
              x1={center.x + center.width / 2}
              y1={center.y + center.height / 2}
              x2={position.x + position.width / 2}
              y2={position.y + position.height / 2}
              stroke="var(--primary)"
              strokeOpacity="0.3"
              strokeWidth="1.4"
              strokeDasharray="4 4"
              markerEnd="url(#stride-map-arrow)"
            />
          );
        })}

        <foreignObject
          x={center.x}
          y={center.y}
          width={center.width}
          height={center.height}
        >
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-primary px-2 text-center text-[9px] leading-snug text-primary-foreground">
            {short(question, 72)}
          </div>
        </foreignObject>

        {nodes.map((citation, index) => {
          const position = positions[index] ?? positions[positions.length - 1];
          return (
            <foreignObject
              key={citation.chunkId}
              x={position.x}
              y={position.y}
              width={position.width}
              height={position.height}
            >
              <div className="flex h-full w-full flex-col rounded-xl border border-border bg-card px-2.5 py-2">
                <p className="text-[9px] font-medium text-primary">
                  {short(citation.documentName, 34)} · p. {citation.page}
                </p>
                <p className="mt-1 line-clamp-3 text-[8.5px] leading-snug text-muted-foreground">
                  {short(citation.heading || citation.snippet, 130)}
                </p>
              </div>
            </foreignObject>
          );
        })}
      </svg>
    </div>
  );
}
