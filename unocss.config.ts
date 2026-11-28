import { defineConfig, presetWind3 } from 'unocss'

export default defineConfig({
  presets: [
    presetWind3(),
  ],
  theme: {
    colors: {
      tsu: {
        theme: 'var(--tsu-theme-color)',
        themeHover: 'var(--tsu-theme-hover)',
        themeInk: 'var(--tsu-theme-ink)',
        bg: 'var(--tsu-bg)',
        bgSubtle: 'var(--tsu-bg-subtle)',
        content: 'var(--tsu-content)',
        contentSolid: 'var(--tsu-content-solid)',
        contentHover: 'var(--tsu-content-hover)',
        elevated: 'var(--tsu-elevated)',
        elevatedSolid: 'var(--tsu-elevated-solid)',
        border: 'var(--tsu-border)',
        text1: 'var(--tsu-text-1)',
        text2: 'var(--tsu-text-2)',
        text3: 'var(--tsu-text-3)',
        text4: 'var(--tsu-text-4)',
      },
    },
    borderRadius: {
      lg: 'var(--tsu-radius-lg)',
      DEFAULT: 'var(--tsu-radius)',
      sm: 'var(--tsu-radius-sm)',
      tile: 'var(--tsu-radius-tile)',
      pill: 'var(--tsu-radius-pill)',
    },
  },
})
