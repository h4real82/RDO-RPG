import previewSpawn from '../data/preview-spawn.json';

export const VALENTINE_START_POINTS = [
  {
    id: 'main-street',
    label: 'Hauptstraße',
    description: 'Mitten in Valentine, nahe den Geschäften und Saloons.',
    image: '/runtime/valentine/frontier-ui/start-main-street.jpg',
    ...previewSpawn,
  },
  {
    id: 'station-road',
    label: 'Am Bahnhof',
    description: 'Auf der Zufahrtsstraße zum Bahnhof.',
    image: '/runtime/valentine/frontier-ui/start-station-road.jpg',
    source: { file: previewSpawn.source.file, traceId: 'valentine:road:0062', pointIndex: 14 },
    position: { x: -199.9033, z: -651.4024 },
  },
] as const;

export type ValentineStartPointId = typeof VALENTINE_START_POINTS[number]['id'];
export const DEFAULT_VALENTINE_START_POINT = VALENTINE_START_POINTS[0];

export function findValentineStartPoint(id: string | undefined) {
  return VALENTINE_START_POINTS.find(point => point.id === id);
}
