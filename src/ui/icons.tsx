const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true } as const;

export const PlayIcon = () => <svg {...base}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>;
export const PauseIcon = () => <svg {...base} stroke-width={3.4}><path d="M8.5 6v12M15.5 6v12" /></svg>;
export const BackIcon = () => <svg {...base}><path d="M17 6l-7.5 6L17 18zM6.5 6v12" /></svg>;
export const ForwardIcon = () => <svg {...base}><path d="M7 6l7.5 6L7 18zM17.5 6v12" /></svg>;
export const PlusIcon = () => <svg {...base}><path d="M12 5v14M5 12h14" /></svg>;
export const MinusIcon = () => <svg {...base}><path d="M5 12h14" /></svg>;
export const ResetIcon = () => <svg {...base}><path d="M4.5 12a7.5 7.5 0 107.5-7.5A7.8 7.8 0 006 7.4L4.5 9M4.5 4.5V9H9" /></svg>;
export const ExpandIcon = () => <svg {...base}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;
export const ShrinkIcon = () => <svg {...base}><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>;
export const CloseIcon = () => <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const DownIcon = () => <svg {...base}><path d="M12 5v14M6 13l6 6 6-6" /></svg>;
export const UpIcon = () => <svg {...base}><path d="M12 19V5M6 11l6-6 6 6" /></svg>;
export const UndoIcon = () => <svg {...base}><path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 12" transform="translate(0 -3)" /></svg>;
export const RedoIcon = () => <svg {...base}><path d="M15 7l5 5-5 5M20 12H10a6 6 0 000 12" transform="translate(0 -3)" /></svg>;
