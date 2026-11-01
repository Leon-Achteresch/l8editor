export interface TooltipVariant {
  id: string;
  name: string;
  summary: string;
  description?: string;
  shortcut?: string;
  context?: string;
}

export interface TooltipDesignProps {
  variant: TooltipVariant;
}
