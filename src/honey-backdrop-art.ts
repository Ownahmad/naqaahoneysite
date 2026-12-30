// Themes for the scene behind the home-page turntable (src/honey-backdrop.tsx): one per honey.
// `image` is a generated, text-free scene in public/images/backdrops/<id>-1600.webp (wide screens), inspired by that
// honey's own poster (citrus grove, sidr trees and honeycomb, arugula flowers, marar thistles; the eucalyptus is our own
// 3D render). Phones get <id>-m.webp: the picture's two halves stacked, so every plant shows on a narrow screen.

export type HoneyTheme = {
  glow: string;            // light behind the jar
  deep: string;            // colour the whole hero is tinted towards
  image?: boolean;         // has public/images/backdrops/<id>-1600.webp and <id>-m.webp
  photo?: string;          // a real text-free photo used, blurred, as the far layer
  particle: 'leaf' | 'petal' | 'seed' | 'sparkle' | 'floret';
  pcol: string[];
};

export const THEMES: Record<string, HoneyTheme> = {
  sidr:                { glow: '#d8701c', deep: '#2a1406', image: true, particle: 'floret', pcol: ['#f2e08a', '#e6cf6a'] },
  jarjeer:             { glow: '#d6b85a', deep: '#1e1f0c', image: true, particle: 'petal',  pcol: ['#f3e9cf', '#e8dcb8'] },
  marar:               { glow: '#b06ac0', deep: '#140e14', image: true, particle: 'petal',  pcol: ['#c27ad8', '#a25cc4', '#e0b0ef'] },
  kina:                { glow: '#d0602a', deep: '#22100a', image: true, particle: 'floret', pcol: ['#fff3d6', '#f3dca6'] },
  'black-seed':        { glow: '#7088c0', deep: '#10121c', image: true, particle: 'seed',   pcol: ['#120c08', '#1f1610'] },
  spring:              { glow: '#f0b42a', deep: '#33240a', image: true, particle: 'petal', pcol: ['#d6402e', '#f2c94c', '#9b6ad0'] },
  white:               { glow: '#f4ead0', deep: '#2e2a20', image: true, particle: 'sparkle', pcol: ['#fffaf0', '#f7e4b5'] },
  citrus:              { glow: '#f08a20', deep: '#2a1604', image: true, particle: 'petal',  pcol: ['#fffaf0', '#f8efd8'] },
  'coriander-parsley': { glow: '#c4c070', deep: '#1e2410', image: true, particle: 'floret', pcol: ['#fbf6e6', '#e6eccc'] },
  nuts:                { glow: '#e9a148', deep: '#30200c', image: true, particle: 'petal',  pcol: ['#fff2d5', '#f4daa8', '#fff8ea'] },
};
export const BRAND_THEME: HoneyTheme = { glow: '#d99a32', deep: '#2b1a08', particle: 'sparkle', pcol: ['#f3c25a', '#f7e4b5'] };

/** One drifting particle (in a 20 × 20 box). */
export function particleArt(kind: HoneyTheme['particle'], color: string) {
  switch (kind) {
    case 'leaf': return `<path d="M2 10Q10 2 18 10Q10 18 2 10Z" fill="${color}"/>`;
    case 'seed': return `<path d="M10 2Q16 10 10 18Q4 10 10 2Z" fill="${color}"/>`;
    case 'sparkle': return `<path d="M10 0L12 8L20 10L12 12L10 20L8 12L0 10L8 8Z" fill="${color}"/>`;
    case 'floret': return `<circle cx="10" cy="10" r="3.4" fill="${color}"/><circle cx="6" cy="8" r="2.4" fill="${color}"/><circle cx="14" cy="9" r="2.4" fill="${color}"/>`;
    default: return `<ellipse cx="10" cy="10" rx="8" ry="5" fill="${color}"/>`;
  }
}
