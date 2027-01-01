import * as React from 'react';

/**
 * Text that reads itself in as you scroll to it: each word goes from faint to full in turn. The
 * words are plain text in the page; reveal.ts moves `--p` and landing.css does the rest, so without
 * script or with reduced motion it is simply there. `swap` text plays when it is shown instead.
 */
export function Read({
  as: Tag = 'p',
  children,
  swap,
  ...rest
}: {
  as?: 'p' | 'h2' | 'h3' | 'dd';
  children: string;
  swap?: boolean;
  className?: string;
  id?: string;
}) {
  const words = children.split(' ');
  return (
    <Tag
      {...rest}
      data-read={swap ? undefined : ''}
      style={{ '--n': words.length } as React.CSSProperties}
    >
      {words.map((w, i) => (
        <React.Fragment key={i}>
          {i ? ' ' : null}
          <span className="w" style={{ '--i': i } as React.CSSProperties}>
            {w}
          </span>
        </React.Fragment>
      ))}
    </Tag>
  );
}
