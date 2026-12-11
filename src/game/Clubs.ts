export interface ClubSpec {
  id: string;
  name: string;
  maxYards: number;
  loftDeg: number;
  rollFactor: number;
  spinInfluence: number;
  isPutter?: boolean;
}

export const CLUBS: ClubSpec[] = [
  { id: '1W', name: '1 Wood (Driver)', maxYards: 230, loftDeg: 13, rollFactor: 0.42, spinInfluence: 1.0 },
  { id: '3W', name: '3 Wood', maxYards: 205, loftDeg: 16, rollFactor: 0.36, spinInfluence: 1.0 },
  { id: '2I', name: '2 Iron', maxYards: 182, loftDeg: 20, rollFactor: 0.30, spinInfluence: 1.1 },
  { id: '5I', name: '5 Iron', maxYards: 158, loftDeg: 27, rollFactor: 0.22, spinInfluence: 1.2 },
  { id: '7I', name: '7 Iron', maxYards: 138, loftDeg: 34, rollFactor: 0.16, spinInfluence: 1.3 },
  { id: '9I', name: '9 Iron', maxYards: 118, loftDeg: 41, rollFactor: 0.10, spinInfluence: 1.4 },
  { id: 'PW', name: 'Pitching Wedge', maxYards: 100, loftDeg: 47, rollFactor: 0.06, spinInfluence: 1.5 },
  { id: 'SW', name: 'Sand Wedge', maxYards: 78, loftDeg: 55, rollFactor: 0.03, spinInfluence: 1.6 },
  { id: 'PT', name: 'Putter', maxYards: 35, loftDeg: 0, rollFactor: 1.0, spinInfluence: 0, isPutter: true },
];
