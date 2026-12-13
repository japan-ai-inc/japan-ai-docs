'use client';

import { useState } from 'react';

export function PageActions({
  markdownUrl,
  lang,
}: {
  markdownUrl: string;
  lang: string;
}) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied'>('idle');
  const isJa = lang === 'ja';

  async function handleCopy() {
    if (status === 'copying') return;
    setStatus('copying');
    try {
      const res = await fetch(markdownUrl);
      if (!res.ok) throw new Error('Failed to fetch markdown');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setStatus('copied');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('idle');
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-fd-border pb-4 text-xs text-fd-muted-foreground">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-fd-border px-2.5 py-1 font-mono transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
      >
        {status === 'copied'
          ? isJa
            ? 'コピーしました'
            : 'Copied!'
          : isJa
            ? 'Markdown をコピー'
            : 'Copy Markdown'}
      </button>
      <a
        href={markdownUrl}
        className="inline-flex items-center gap-1 rounded-md border border-fd-border px-2.5 py-1 font-mono transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
      >
        {isJa ? 'Markdown で表示' : 'View as Markdown'}
      </a>
      <a
        href="/llms.txt"
        className="inline-flex items-center gap-1 rounded-md border border-fd-border px-2.5 py-1 font-mono transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
      >
        llms.txt
      </a>
    </div>
  );
}
