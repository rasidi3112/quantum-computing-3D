import type { ComponentChildren, TargetedKeyboardEvent } from 'preact';
import { useId } from 'preact/hooks';

interface ButtonProps {
  readonly onClick: () => void;
  readonly children: ComponentChildren;
  readonly kind?: 'primary' | 'quiet' | 'icon' | 'plain';
  readonly label?: string;
  readonly disabled?: boolean;
  readonly class?: string;
}

export function Button({ onClick, children, kind = 'plain', label, disabled, class: extra = '' }: ButtonProps) {
  return (
    <button type="button" class={`button ${kind === 'plain' ? '' : kind} ${extra}`} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ComponentChildren }) {
  return (
    <button type="button" class="toggle" aria-pressed={on} onClick={() => onChange(!on)}>
      {children}
    </button>
  );
}

interface SegmentsProps<T> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly text: string }[];
  readonly onChange: (value: T) => void;
}

export function Segments<T extends string | number>({ label, value, options, onChange }: SegmentsProps<T>) {
  const move = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const index = options.findIndex((o) => o.value === value);
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    (event.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div class="field">
      <span class="caption">{label}</span>
      <div class="segments" role="radiogroup" aria-label={label} onKeyDown={move}>
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={option.value === value} tabIndex={option.value === value ? 0 : -1} onClick={() => onChange(option.value)}>
            {option.text}
          </button>
        ))}
      </div>
    </div>
  );
}

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly shown: string;
  readonly onInput: (value: number) => void;
}

export function Slider({ label, value, min, max, step, shown, onInput }: SliderProps) {
  const id = useId();
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <div class="field">
      <div class="caption">
        <label for={id}>{label}</label>
        <output for={id}>{shown}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} style={{ '--fill': fill }} onInput={(event) => onInput(Number(event.currentTarget.value))} />
    </div>
  );
}
