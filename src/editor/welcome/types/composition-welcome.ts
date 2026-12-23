export interface CompositionWelcomeProps {
  busy: boolean;
  hasProject: boolean;
  onNewProject: () => void;
  onCreate: () => void;
  onBrowse: () => void;
  onDemo: () => void;
  onFirstSteps: () => void;
  onAddons: () => void;
}
