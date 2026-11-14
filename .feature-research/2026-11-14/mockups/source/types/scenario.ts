export type Scenario = 'loaded' | 'empty' | 'loading' | 'error' | 'success';
export interface ScenarioBarProps { value: Scenario; onChange: (value: Scenario) => void; }
