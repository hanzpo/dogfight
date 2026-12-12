import type { ReactNode } from "react";
import type { Choice } from "../setup";

/**
 * A row of mutually exclusive options, as real radio buttons, so the browser
 * gives a screen reader the group and its choice and the arrow keys move
 * within it.
 */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  choices,
  value,
  onChange,
  children,
  initialFocus,
  variant = "pills",
}: {
  legend: string;
  name: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Anything else that belongs on the same row, after the options. */
  children?: ReactNode;
  /** When a dialog opens, focus the checked option. */
  initialFocus?: boolean;
  /** Separate pills, or one joined control. */
  variant?: "pills" | "segmented";
}) {
  return (
    <fieldset className={`choice-group ${variant}`}>
      <legend>{legend}</legend>
      <div className="choice-options">
        {choices.map((choice) => (
          <label key={choice.value} className="choice">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={choice.value === value}
              data-initial-focus={initialFocus && choice.value === value || undefined}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
}
