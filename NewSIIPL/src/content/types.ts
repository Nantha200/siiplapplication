/** Block model produced by tools/extract-jsx.js (ordered text extracted from the website JSX). */
export type TextTag =
  | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
  | 'p' | 'li' | 'blockquote' | 'figcaption' | 'th' | 'td' | 'label' | 'summary';

export type Block =
  | { t: TextTag; text: string }
  | { t: 'img'; src: string; alt: string }
  | { t: 'data'; name: string }
  | { t: 'list'; items: Array<string | Record<string, unknown>> };

export interface Doc {
  blocks: Block[];
  data: Record<string, unknown>;
}
