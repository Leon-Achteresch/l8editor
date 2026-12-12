export interface AiChatSuggestionsProps {
  suggestions: readonly string[];
  onPick: (text: string) => void;
}
