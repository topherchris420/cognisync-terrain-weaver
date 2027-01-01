import type { ReactNode } from "react";

interface Props {
  id: string;
  title: string;
  /** One line that says what is inside. */
  line: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

/** A deeper section: a title and one line until someone wants the rest. */
export function Fold({ id, title, line, open, onToggle, className = "", children }: Props) {
  return (
    <section id={id} className={`fl-section fl-fold ${className}`} aria-labelledby={`${id}-title`}>
      <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
        <summary>
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{line}</p>
        </summary>
        <div className="fl-fold-body">{children}</div>
      </details>
    </section>
  );
}
