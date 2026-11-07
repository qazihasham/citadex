# citadex.d.ts

TypeScript types for every component's props. The quickest way to see a component's API.

Reference only: this is the original Citadex Navy implementation, kept for its styling, motion and UI behaviour. App code is written fresh in the chosen framework from these references; do not import this file.

```ts
import type * as React from 'react';

/** Tool hues: Studio tools, their outputs and sheet headers. Never used for projects or notebooks. */
export type ToolColor = 'cobalt' | 'indigo' | 'berry' | 'teal' | 'brick' | 'forest' | 'amber' | 'gold' | 'slate';
/** @deprecated use ToolColor */
export type IdentityColor = ToolColor;
/** Project-card ground tokens. */
/** Project hues: a project's cover and the AppIcon of every notebook in it. `project-none` is for notebooks outside any project. */
export type ProjectColor = 'project-ruby' | 'project-copper' | 'project-bronze' | 'project-moss' | 'project-pine' | 'project-ocean' | 'project-violet' | 'project-plum' | 'project-wine' | 'project-cocoa';
export type NotebookColor = ProjectColor | 'project-none';
export type IconName = 'plus' | 'close' | 'check' | 'chevron-down' | 'chevron-right' | 'arrow-up' | 'arrow-right' | 'return' | 'more' | 'search' | 'globe' | 'spark' | 'upload' | 'audio' | 'slides' | 'video' | 'mind' | 'report' | 'cards' | 'quiz' | 'infographic' | 'table' | 'markdown' | 'file' | 'pin' | 'copy' | 'settings' | 'user' | 'sort' | 'grid' | 'list' | 'play' | 'folder' | 'cycle' | 'panel-left' | 'panel-right' | 'tune' | 'link' | 'share' | 'pencil' | 'trash' | 'info-circle' | 'check-circle' | 'alert-triangle' | 'x-circle' | 'goggles' | 'chart' | 'brain' | 'home' | 'scales' | 'compass' | 'clock' | 'layers' | 'book';
export interface Option<V = string> { value: V; label: React.ReactNode }

export interface IconProps { name: IconName; size?: 16 | 18 | 20 | 24 | number; label?: string; strokeWidth?: number; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;
export interface AppIconProps { icon?: IconName; color?: ToolColor | NotebookColor | string; size?: 'sm' | 'md' | 'lg'; label?: string; children?: React.ReactNode }
export declare function AppIcon(props: AppIconProps): React.ReactElement;
export interface AvatarProps { name?: string; initials?: string; size?: 'sm' | 'md' | 'lg' }
export declare function Avatar(props: AvatarProps): React.ReactElement;
export interface BadgeProps { tone?: 'new' | 'beta' | 'plus' | 'neutral' | 'success' | 'warning' | 'danger' | 'info'; children?: React.ReactNode }
export declare function Badge(props: BadgeProps): React.ReactElement;
/** A neutral, user-defined label. Tags never carry colour. */
export interface TagProps { children: string; onRemove?: () => void }
export declare function Tag(props: TagProps): React.ReactElement;
export interface KbdProps { children: React.ReactNode }
export declare function Kbd(props: KbdProps): React.ReactElement;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary' | 'tonal' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; icon?: IconName; iconRight?: IconName; loading?: boolean; href?: string }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon: IconName; label: string; variant?: 'plain' | 'round'; pressed?: boolean }
export declare function IconButton(props: IconButtonProps): React.ReactElement;
export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon?: IconName; selected?: boolean; shape?: 'pill' | 'outline' | 'add'; count?: number }
export declare function Chip(props: ChipProps): React.ReactElement;
export interface SegmentedControlProps { options: Array<Option & { badge?: string }>; label: string; value?: string; defaultValue?: string; onChange?: (value: string) => void }
export declare function SegmentedControl(props: SegmentedControlProps): React.ReactElement;
export interface TabsProps { items: Array<Option & { icon?: IconName }>; label?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void }
export declare function Tabs(props: TabsProps): React.ReactElement;
export type MenuItem = { type: 'header'; label: string } | { type: 'separator' } | { label: string; icon?: IconName; onSelect?: () => void; checked?: boolean; shortcut?: string; danger?: boolean };
export interface MenuProps { label: string; items: MenuItem[]; triggerIcon?: IconName; triggerLabel?: string; align?: 'start' | 'end'; open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void }
export declare function Menu(props: MenuProps): React.ReactElement;

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> { label?: string; hint?: string; error?: string; multiline?: boolean; kbd?: string; onAcceptSuggestion?: (suggestion: string) => void; badge?: string }
export declare function TextField(props: TextFieldProps): React.ReactElement;
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { label?: string; hint?: string; error?: string; options: Option[] }
export declare function Select(props: SelectProps): React.ReactElement;
export interface SearchFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string }
export declare function SearchField(props: SearchFieldProps): React.ReactElement;
export interface CheckboxProps { checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean; icon?: IconName; children?: React.ReactNode }
export declare function Checkbox(props: CheckboxProps): React.ReactElement;
export interface RadioGroupProps { label: string; options: Array<Option & { disabled?: boolean }>; value?: string; defaultValue?: string; onChange?: (value: string) => void }
export declare function RadioGroup(props: RadioGroupProps): React.ReactElement;
export interface SwitchProps { label?: string; description?: string; ariaLabel?: string; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean }
export declare function Switch(props: SwitchProps): React.ReactElement;
export interface OptionCardsProps { label: string; options: Array<{ value: string; title: React.ReactNode; description?: React.ReactNode; badge?: string; icon?: IconName }>; variant?: 'default' | 'compact'; minWidth?: number; value?: string; defaultValue?: string; onChange?: (value: string) => void }
export declare function OptionCards(props: OptionCardsProps): React.ReactElement;
export interface SliderProps { label?: string; hint?: string; min?: number; max?: number; step?: number; value?: number; defaultValue?: number; onChange?: (value: number) => void; format?: (value: number) => React.ReactNode }
export declare function Slider(props: SliderProps): React.ReactElement;
export interface ImagePickerProps { label: string; options: Array<{ value: string; label: string; color?: string; src?: string; art?: React.ReactNode }>; value?: string; defaultValue?: string; onChange?: (value: string) => void }
export declare function ImagePicker(props: ImagePickerProps): React.ReactElement;
export interface ComposerProps { placeholder?: string; meta?: React.ReactNode; value?: string; onChange?: (value: string) => void; onSend?: (text: string) => void; onSettings?: (() => void) | false }
export declare function Composer(props: ComposerProps): React.ReactElement;
export interface ResearchBoxProps { placeholder?: string; scopes?: string[]; modes?: string[]; onSearch?: (q: { query: string; scope: string; mode: string }) => void }
export declare function ResearchBox(props: ResearchBoxProps): React.ReactElement;
export interface DropzoneProps { title?: string; hint?: string; accept?: string; multiple?: boolean; onFiles?: (files: File[]) => void }
export declare function Dropzone(props: DropzoneProps): React.ReactElement;

export interface AlertProps { tone?: 'info' | 'success' | 'warning' | 'danger'; title?: string; children?: React.ReactNode; action?: React.ReactNode; onDismiss?: () => void }
export declare function Alert(props: AlertProps): React.ReactElement;
export interface ToastProps { tone?: 'neutral' | 'danger'; icon?: IconName; children: React.ReactNode; action?: string; onAction?: () => void }
export declare function Toast(props: ToastProps): React.ReactElement;
export interface TooltipProps { label: string; delay?: number; defaultOpen?: boolean; children: React.ReactNode }
export declare function Tooltip(props: TooltipProps): React.ReactElement;
export interface SpinnerProps { size?: number; label?: string }
export declare function Spinner(props: SpinnerProps): React.ReactElement;
export interface ProgressProps { value: number; max?: number; label?: string; showValue?: boolean }
export declare function Progress(props: ProgressProps): React.ReactElement;
export interface GenerationEstimateProps { seconds?: number; secondsMax?: number; tokens?: number; tokensMax?: number; calculating?: boolean; label?: string | false; hint?: string }
export declare function GenerationEstimate(props: GenerationEstimateProps): React.ReactElement;
export interface SkeletonProps { width?: number | string; height?: number | string; round?: boolean; radius?: number }
export declare function Skeleton(props: SkeletonProps): React.ReactElement;
export interface EmptyStateProps { icon?: IconName; title: string; children?: React.ReactNode; action?: React.ReactNode }
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;

export interface SheetProps { title: React.ReactNode; icon?: IconName; color?: ToolColor | string; children?: React.ReactNode; footer?: React.ReactNode; onClose?: () => void; width?: number | string }
export declare function Sheet(props: SheetProps): React.ReactElement;
export interface DialogProps extends SheetProps { open: boolean }
export declare function Dialog(props: DialogProps): React.ReactElement | null;
export interface AppBarProps { title?: string; href?: string; tabs?: React.ReactNode; search?: React.ReactNode; end?: React.ReactNode; children?: React.ReactNode }
export declare function AppBar(props: AppBarProps): React.ReactElement;
export interface PanelProps {
  title: string; side?: 'left' | 'right'; width?: number | string;
  /** Up to two extra header IconButtons, placed before the collapse button. */
  actions?: React.ReactNode;
  /** Pinned under the scrolling body, above a hairline. One row of actions. */
  footer?: React.ReactNode;
  onCollapse?: () => void;
  /** Render as a 56px rail: an expand button, then one IconButton per rail item. */
  collapsed?: boolean; onExpand?: () => void; rail?: Array<{ icon: IconName; label: string; onClick?: () => void }>;
  children?: React.ReactNode;
}
export declare function Panel(props: PanelProps): React.ReactElement;
/** A titled group inside a Panel body. Consecutive sections are divided by a hairline. */
export interface PanelSectionProps { title?: string; label?: string; action?: React.ReactNode; children?: React.ReactNode }
export declare function PanelSection(props: PanelSectionProps): React.ReactElement;

export interface NotebookCardProps { title: string; meta: string; icon: IconName; /** The notebook's project colour, or 'project-none'. */ color: NotebookColor; href?: string; onMenu?: () => void }
export declare function NotebookCard(props: NotebookCardProps): React.ReactElement;
/** Number of notebooks in the project, shown as a pill on the cover. `notebooks` is still accepted and counted. */
export interface ProjectCardProps { title: string; description?: string; count?: number; notebooks?: unknown[]; updated?: string; meta?: string; color?: ProjectColor; pattern?: 'rings' | 'tiles' | 'arches'; href?: string; onMenu?: () => void }
export declare function ProjectCard(props: ProjectCardProps): React.ReactElement;
export interface ListRowProps { title: string; meta?: string; leading?: React.ReactNode; trailing?: React.ReactNode; href?: string }
export declare function ListRow(props: ListRowProps): React.ReactElement;
export interface SourceRowProps { name: string; icon?: IconName; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void }
export declare function SourceRow(props: SourceRowProps): React.ReactElement;
export interface StudioTileProps { label: string; icon: IconName; color: ToolColor; badge?: string; onClick?: () => void }
export declare function StudioTile(props: StudioTileProps): React.ReactElement;
export interface OutputRowProps { title: string; meta?: string; icon?: IconName; color?: ToolColor; pending?: boolean; playable?: boolean; onPlay?: () => void; onMenu?: () => void }
export declare function OutputRow(props: OutputRowProps): React.ReactElement;
export interface SuggestionCardProps { children: React.ReactNode; onClick?: () => void }
export declare function SuggestionCard(props: SuggestionCardProps): React.ReactElement;
export declare function Logo(): React.ReactElement;
export declare function ProjectArt(props: { pattern?: 'rings' | 'tiles' | 'arches' }): React.ReactElement;
/** Container for ListRows: surface-1, radius-xl, hairline dividers. */
export declare function List(props: { role?: string; children: React.ReactNode }): React.ReactElement;
/** Studio tiles: 152px-minimum columns, 8px apart. */
export declare function StudioGrid(props: { children: React.ReactNode }): React.ReactElement;
/** NotebookCards and ProjectCards: 240px-minimum columns, 12px apart. */
export declare function CardGrid(props: { children: React.ReactNode }): React.ReactElement;
/** SuggestionCards: 176px-minimum columns. */
export declare function SuggestionGrid(props: { children: React.ReactNode }): React.ReactElement;
/** Groups Checkboxes or SourceRows; rows extend 12px past the content edge. */
export declare function CheckboxGroup(props: { label?: string; children: React.ReactNode }): React.ReactElement;

declare global {
  interface Window {
    Citadex: {
      Icon: typeof Icon & { names: IconName[] }; Logo: () => React.ReactElement; AppIcon: typeof AppIcon; Avatar: typeof Avatar; Badge: typeof Badge; Tag: typeof Tag; Kbd: typeof Kbd;
      Button: typeof Button; IconButton: typeof IconButton; Chip: typeof Chip; SegmentedControl: typeof SegmentedControl; Tabs: typeof Tabs; Menu: typeof Menu;
      TextField: typeof TextField; Select: typeof Select; SearchField: typeof SearchField; Checkbox: typeof Checkbox; RadioGroup: typeof RadioGroup; Switch: typeof Switch;
      OptionCards: typeof OptionCards; Slider: typeof Slider; ImagePicker: typeof ImagePicker; Composer: typeof Composer; ResearchBox: typeof ResearchBox; Dropzone: typeof Dropzone;
      Alert: typeof Alert; Toast: typeof Toast; Tooltip: typeof Tooltip; Spinner: typeof Spinner; Progress: typeof Progress; GenerationEstimate: typeof GenerationEstimate; Skeleton: typeof Skeleton; EmptyState: typeof EmptyState;
      Sheet: typeof Sheet; Dialog: typeof Dialog; AppBar: typeof AppBar; Panel: typeof Panel;
      NotebookCard: typeof NotebookCard; ProjectCard: typeof ProjectCard; List: (p: { children: React.ReactNode }) => React.ReactElement; ListRow: typeof ListRow; SourceRow: typeof SourceRow;
      StudioTile: typeof StudioTile; StudioGrid: (p: { children: React.ReactNode }) => React.ReactElement; OutputRow: typeof OutputRow; SuggestionCard: typeof SuggestionCard;
      CardGrid: (p: { children: React.ReactNode }) => React.ReactElement; SuggestionGrid: (p: { children: React.ReactNode }) => React.ReactElement; CheckboxGroup: (p: { label?: string; children: React.ReactNode }) => React.ReactElement;
      PanelSection: typeof PanelSection;
    };
  }
}

```
