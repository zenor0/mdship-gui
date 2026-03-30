import type React from 'react';
import { DesktopSettings } from '../../shared/types';

export type { SettingsTab } from '../../shared/settings-schema';

export type RuntimePathSettingKey =
  | 'mdshipPath'
  | 'latexPath'
  | 'typstPath'
  | 'pandocPath'
  | 'mermaidPath';

export type SettingsChangeHandler = (key: keyof DesktopSettings, value: unknown) => void;

export interface SettingsSearchResultItem {
  key: keyof DesktopSettings;
  label: string;
  description: string;
  sectionTitle: string;
}

export interface SettingsSidebarProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchKeyDown: React.KeyboardEventHandler<HTMLInputElement>;
  isSearchOpen: boolean;
  searchResults: SettingsSearchResultItem[];
  onSelectSearchResult: (key: keyof DesktopSettings) => void;
  onHeaderMouseDown?: React.MouseEventHandler<HTMLDivElement>;
}
