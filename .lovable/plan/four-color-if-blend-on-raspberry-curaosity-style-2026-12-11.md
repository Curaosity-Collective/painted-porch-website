# Four-color IF blend on raspberry (Curaosity style)

## Goal
When the IF in shIFt sits in raspberry text or on a raspberry background, it shows one smooth sweep through four PPS colors: Gold, Lime, Teal and Purple. This follows the multi-color headline on curaosity.com, where the color keeps moving across the letters instead of splitting into two solid blocks.

## Steps
1. **Browser sample first, with no site change.** Build a comparison sheet from the real site styles: the Architect ShIFt heading on raspberry, a raspberry eyebrow ("Do Good ShIFt"), and italic and spaced-capital sizes. Show two strengths side by side:
   - A: rich brand shades (closest to Curaosity)
   - B: brighter shades of the same four colors, for stronger contrast on raspberry
   Share it in chat and wait for your pick.
2. **Apply your pick** to every raspberry-text and raspberry-background IF across the site. Other approved IF treatments stay as they are (solid raspberry for problem or cost wording, and the colors on Blue Door, Ignite, Amplify and Embody pages).
3. **Check** desktop, your preview size and phone: no italic clipping, all four colors visible on both the I and the F, and the IF still readable against raspberry.
4. **Update the saved design rule** to record the four-color blend and that lime-to-purple, teal-to-cobalt and the single-color samples were rejected.

## Technical details
- `src/styles/v3.css`: replace the lime/purple rules under `:is(.text-raspberry, …) .if-blend(-light)` and `:is(.bg-align-ink, .bg-align-deep, .bg-raspberry, …) .if-blend` with `linear-gradient(100deg, gold 0%, lime 33%, teal 66%, purple 100%)`, built from the brand tokens. On raspberry backgrounds, mix the purple and teal toward lighter tints, but only enough to keep their color so they don't turn grey.
- Keep the `padding-inline` / `margin-inline` italic overhang fix and the forced-colors fallback.
- Interpolate in oklch so the midpoints don't go muddy.
- Memory: `style/if-treatment.md` and its index line.
