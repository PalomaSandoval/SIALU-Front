import type { Key, ReactNode } from 'react';

export type CatalogStatus = 'all' | 'active' | 'inactive';
export interface CatalogLabels {
  title: string; singular: string; plural: string;
  all: string; active: string; inactive: string;
  activeState: string; inactiveState: string;
  empty: string; search: string;
}
export interface CatalogDetail<T> {
  key: string; label: string; value: (item: T) => ReactNode;
}
export interface CatalogAction<T> {
  key: string; label: string; icon: ReactNode; onClick: (item: T) => void;
  /** 'danger' for irreversible actions (e.g. permanent deletion). */
  tone?: 'danger';
}
export interface CatalogListProps<T> {
  items: readonly T[];
  getKey: (item: T) => Key;
  getTitle: (item: T) => string;
  getSubtitle?: (item: T) => string;
  getImageUrl?: (item: T) => string | null | undefined;
  getSearchText?: (item: T) => string;
  isActive?: (item: T) => boolean;
  details?: readonly CatalogDetail<T>[];
  actions?: readonly CatalogAction<T>[];
  loading?: boolean; busy?: boolean; error?: string; pageSize?: number;
  labels?: Partial<CatalogLabels>;
  /** Status tabs to offer (default: all, active and inactive) and the one selected first (default: the first offered). */
  statuses?: readonly CatalogStatus[];
  initialStatus?: CatalogStatus;
  columnTitle?: string;
  editLabel?: string;
  reactivateLabel?: string;
  onClearFilters?: () => void;
  onRetry?: () => void;
  onEdit?: (item: T) => void;
  canEdit?: (item: T) => boolean;
  canToggle?: (item: T) => boolean;
  // Confirmation and persistence belong to the calling catalog.
  onToggle?: (item: T) => void | Promise<void>;
}
export interface CatalogRowView {
  key: Key; title: string; subtitle?: string; imageUrl?: string | null; active?: boolean;
  details: { key: string; label: string; value: ReactNode }[];
  onEdit?: () => void; onToggle?: () => void;
  actions?: { key: string; label: string; icon: ReactNode; onClick: () => void; tone?: 'danger' }[];
}
