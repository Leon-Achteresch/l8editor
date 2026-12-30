export interface Filter {
  low: number;
  band: number;
  high: number;
  run: (input: number) => void;
  tune: (frequency: number, resonance: number) => void;
}
