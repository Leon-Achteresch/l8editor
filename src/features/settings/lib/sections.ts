import { BadgeCheck, Clapperboard, Cpu, History, Keyboard, Palette, Play, Plug, RefreshCw, ShieldCheck, SlidersHorizontal, SquareArrowOutUpRight, SquareStack } from "lucide-react";

export const SETTINGS_SECTIONS = [
  { id: "general", label: "Allgemein", icon: SlidersHorizontal },
  { id: "appearance", label: "Darstellung", icon: Palette },
  { id: "project", label: "Neue Projekte", icon: Clapperboard },
  { id: "timeline", label: "Timeline", icon: SquareStack },
  { id: "playback", label: "Wiedergabe", icon: Play },
  { id: "storage", label: "Speicher & Leistung", icon: Cpu },
  { id: "backup", label: "Sicherungen", icon: History },
  { id: "export", label: "Export", icon: SquareArrowOutUpRight },
  { id: "shortcuts", label: "Tastenkürzel", icon: Keyboard },
  { id: "mcp", label: "KI & MCP", icon: Plug },
  { id: "privacy", label: "Datenschutz", icon: ShieldCheck },
  { id: "license", label: "Lizenz", icon: BadgeCheck },
  { id: "desktop", label: "Updates & System", icon: RefreshCw },
] as const;
