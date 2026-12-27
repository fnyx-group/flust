// A title can have one part in the italic accent. The translation marks it, so that each language
// chooses its words: "Laisse passer <i>la vague.</i>".
export type AccentedText = {
  readonly before: string;
  // Empty when nothing is marked.
  readonly accent: string;
  readonly after: string;
};

const MARKED = /^([^<]*)<i>([^<]+)<\/i>([^<]*)$/;

// A text whose marks are wrong is shown as it is: a test refuses them in the translations.
export function accentedText(text: string): AccentedText {
  const [, before = text, accent = '', after = ''] = MARKED.exec(text) ?? [];
  return { before, accent, after };
}

// The same words without the marks, for a place that has a single style.
export function plainText(text: string): string {
  const { before, accent, after } = accentedText(text);
  return before + accent + after;
}
