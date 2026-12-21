# Design system

Screens are drawn at exactly 1080 x 1920 and scaled to fit the window. Tokens live in `apps/mirror/src/index.css`.

| Token | Value | Use |
|---|---|---|
| Background | `#000000` | Black pixels disappear behind the glass |
| `paper` | `#F5F5F7` | Main text |
| `muted` | `#A1A1AA` | Supporting text |
| `mint` | `#75D6C2` | Main action, progress, Good |
| `lavender` | `#B7A7EE` | Labels, tips, Easy |
| `gold` | `#E8C77C` | Goal reached, game answers, Hard |
| `coral` | `#F08C73` | Again |
| `glass` | white at 9% | Cards and quiet buttons |

- **Typeface:** Figtree, bundled for offline use. It is close to the lettering in the mockups.
- **Sizes:** card question 80 px, answer 80 to 116 px, body 42 to 46 px, smallest text 30 px. These are larger than the roadmap's starting values because the mockups are. Check them from standing distance.
- **Anki cards** keep their own layout and fonts. Mirror colors make the background clear, the text `paper` and cloze answers `mint`. Settings can switch back to the deck's own night colors and change the text size.
- **Glass is a flat tint, not a live blur.** There is nothing behind it to blur on a real mirror, and blur is slow on a Raspberry Pi.
- **Bright areas hide the reflection.** Keep large light shapes to the exam room.
- **Focus ring:** a white outline shows the remote's position, only while keys are in use.
