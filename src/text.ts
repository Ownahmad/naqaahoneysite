// Bilingual string helper, kept free of React so the Worker (server) can share the product catalog.
export type Text = { ar: string; en: string };
export const text = (ar: string, en: string): Text => ({ ar, en });
