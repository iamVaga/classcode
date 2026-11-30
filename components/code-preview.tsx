import type {ReactNode} from 'react';
import {highlight} from '@/lib/highlight';

export default function CodePreview({code, selection}: {code: string; selection?: readonly [number, number]}) {
  let offset = 0;
  const rendered: ReactNode[] = [];
  for (const token of highlight(code)) {
    const start = offset;
    offset += token.text.length;
    const className = 'syntax-' + token.kind;
    if (!selection || selection[0] === selection[1] || selection[1] <= start || selection[0] >= offset) {
      rendered.push(<span className={className} key={start}>{token.text}</span>);
      continue;
    }
    const from = Math.max(0, selection[0] - start);
    const to = Math.min(token.text.length, selection[1] - start);
    rendered.push(<span className={className} key={start}>
      {token.text.slice(0, from)}
      <span className="compiler-selected-code">{token.text.slice(from, to)}</span>
      {token.text.slice(to)}
    </span>);
  }
  return <code className="color-code">{rendered}</code>;
}
