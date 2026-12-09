import { Fragment, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const CDN = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64";

function fileOf(char: string): string {
  return Array.from(char, (c) => (c.codePointAt(0) ?? 0).toString(16)).join("-");
}

/** Emoji no estilo Apple, como imagem, para aparecer igual em qualquer aparelho. */
export function Emoji({
  char,
  size = 24,
  className,
}: {
  char: string;
  size?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <span className={className} style={{ fontSize: size * 0.9, lineHeight: 1 }} aria-hidden>
        {char}
      </span>
    );
  }
  return (
    <img
      src={`${CDN}/${fileOf(char)}.png`}
      alt={char}
      width={size}
      height={size}
      draggable={false}
      onError={() => setBroken(true)}
      className={cn("inline-block shrink-0 select-none align-[-0.18em]", className)}
      style={{ width: size, height: size }}
    />
  );
}

const INLINE = /(🔵|🔴|🟡|🔁|✅|❌)/g;

/** Texto com os emojis das mensagens trocados por imagem. */
export function EmojiText({ text, size = 16 }: { text: string; size?: number }): ReactNode {
  return text.split(INLINE).map((part, i) =>
    INLINE.test(part) ? (
      <Emoji key={i} char={part} size={size} className="mx-0.5" />
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
