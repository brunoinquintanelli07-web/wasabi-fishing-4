import { useEffect, useRef, useState } from "react";
import { VENUE_NAMES, type Rect, type Venue } from "@/features/venues/plans";
import { findSpecies } from "../catalog";
import styles from "./MapPanel.module.css";
import type { FishingSession } from "./session";
import type { Chart } from "./Stage";

/** Pixels per metre of the drawing of the ground. */
const DENSITY = 8;

interface Marker {
  id: string;
  name: string;
  description: string;
  x: number;
  z: number;
  /** Fishing spots are circles of their real size; the rest are pins. */
  radius?: number;
  letter: string;
}

const VENUE_INFO: Partial<Record<Venue["kind"], [letter: string, description: string]>> = {
  fishmonger: ["P", "Vendé acá los peces de la mochila."],
  tackle: ["T", "Cañas, carnadas y señuelos."],
  casino: ["C", "Ruleta y tragamonedas, detrás de las cortinas."],
  dance: ["B", "Pista de baile. El DJ cambia la música."],
  radio: ["R", "Al lado de la caja de pesca, en la punta del muelle."],
  pastry: ["G", "Bajando la escalera, entre las dos tiendas. Tortas."],
};

interface MapPanelProps {
  session: FishingSession;
  chart: Chart;
}

/** Map of the scene with the player on it. Each marker explains its place. */
export function MapPanel({ session, chart }: MapPanelProps) {
  const { bounds, building, rooms, dock } = chart;
  const { venues, spots } = session.place;
  const markers: Marker[] = [
    ...spots.map((spot, i) => ({ ...spot, letter: String(i + 1) })),
    ...venues.flatMap(({ kind, x, z, chart: mark }) => {
      const info = VENUE_INFO[kind];
      return info ? [{ id: kind, name: VENUE_NAMES[kind], letter: info[0], description: info[1], x: mark?.x ?? x, z: mark?.z ?? z }] : [];
    }),
  ];
  const [chosenId, setChosenId] = useState(markers[0].id);
  const chosen = markers.find(({ id }) => id === chosenId)!;
  const favours = spots.find(({ id }) => id === chosenId)?.favours;

  const box = `${bounds.left} ${bounds.back} ${bounds.right - bounds.left} ${bounds.front - bounds.back}`;
  const shape = ({ left, right, back, front }: Rect) => ({ x: left, y: back, width: right - left, height: front - back });

  return (
    <>
      <h2 className={styles.title}>Mapa</h2>
      <div className={styles.layout}>
        <div className={styles.map} style={{ aspectRatio: `${bounds.right - bounds.left} / ${bounds.front - bounds.back}` }}>
          <Ground chart={chart} />
          <svg viewBox={box} role="img" aria-label="Plano del café, el muelle y la laguna">
            {dock.map((rect) => <rect key={rect.back} {...shape(rect)} className={styles.dock} />)}
            <rect {...shape(building)} rx={0.4} className={styles.building} />
            {rooms.map((rect) => <rect key={`${rect.left} ${rect.back}`} {...shape(rect)} className={styles.room} />)}
            {spots.map((spot) => (
              <circle key={spot.id} cx={spot.x} cy={spot.z} r={spot.radius} className={styles.spot} data-chosen={spot.id === chosenId || undefined} />
            ))}
          </svg>
          {markers.map((marker) => (
            <button
              key={marker.id}
              type="button"
              className={styles.marker}
              data-spot={marker.radius ? true : undefined}
              aria-pressed={marker.id === chosenId}
              aria-label={marker.name}
              style={{
                left: `${((marker.x - bounds.left) / (bounds.right - bounds.left)) * 100}%`,
                top: `${((marker.z - bounds.back) / (bounds.front - bounds.back)) * 100}%`,
              }}
              onClick={() => setChosenId(marker.id)}
            >
              {marker.letter}
            </button>
          ))}
          {/* Over the markers, so that none hides the player. */}
          <svg viewBox={box} role="img" aria-label="Tu posición" className={styles.over}>
            <Player session={session} />
          </svg>
        </div>
        <div className={styles.side}>
          <div className={styles.info} aria-live="polite">
            <h3>{chosen.name}</h3>
            <p>{chosen.description}</p>
            {favours && (
              <p>Pican más: {favours.map((id) => findSpecies(id)!.name.toLowerCase()).join(", ")}.</p>
            )}
            <Distance session={session} x={chosen.x} z={chosen.z} />
          </div>
          <List title="Dónde pescar" markers={markers.filter((it) => it.radius)} chosenId={chosenId} onChoose={setChosenId} />
          <List title="Lugares" markers={markers.filter((it) => !it.radius)} chosenId={chosenId} onChoose={setChosenId} />
        </div>
      </div>
    </>
  );
}

function List({ title, markers, chosenId, onChoose }: {
  title: string; markers: Marker[]; chosenId: string; onChoose: (id: string) => void;
}) {
  return (
    <>
      <h3 className={styles.heading}>{title}</h3>
      <ul className={styles.list}>
        {markers.map((marker) => (
          <li key={marker.id}>
            <button type="button" aria-pressed={marker.id === chosenId} onClick={() => onChoose(marker.id)}>
              <span data-spot={marker.radius ? true : undefined}>{marker.letter}</span>
              {marker.name}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Distance({ session, x, z }: { session: FishingSession; x: number; z: number }) {
  const { player } = session;
  return <p className={styles.distance}>Estás a {Math.round(Math.hypot(x - player.x, z - player.z))} m</p>;
}

/** Land and water, from the same function that shapes the terrain. */
function Ground({ chart: { bounds, shoreDistance } }: { chart: Chart }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = Math.round((bounds.right - bounds.left) * DENSITY);
  const height = Math.round((bounds.front - bounds.back) * DENSITY);
  useEffect(() => {
    const context = canvas.current!.getContext("2d")!;
    const image = context.createImageData(width, height);
    const [grass, sand, shallow, water] = [[151, 180, 84], [214, 200, 142], [165, 219, 209], [120, 194, 184]];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const shore = shoreDistance(bounds.left + x / DENSITY, bounds.back + y / DENSITY);
        const color = shore > 0.7 ? grass : shore > 0 ? sand : shore > -1.6 ? shallow : water;
        image.data.set([...color, 255], (y * width + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
  }, [bounds, shoreDistance, width, height]);
  return <canvas ref={canvas} width={width} height={height} />;
}

/** The player is still while the map is open, so one drawing is enough. */
function Player({ session }: { session: FishingSession }) {
  const { player, heading } = session;
  const turn = (Math.atan2(heading.x, -heading.z) * 180) / Math.PI;
  return (
    <g transform={`translate(${player.x} ${player.z}) rotate(${turn})`} className={styles.player} data-testid="player">
      <path d="M0 0L-3.4 -7H3.4Z" className={styles.sight} />
      <path d="M0 -1.7L1.25 1.3L0 0.6L-1.25 1.3Z" />
    </g>
  );
}
