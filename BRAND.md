# Unhiro workspace artwork

The browser tab and the sidebar share `favicon.svg`. The website supplies the same mark, `hero.webp`, and `cloudscape.webp`. These files live in each repository so both builds are independent.

Keep the detail views focused on the data. Use the robot to explain what happened when a page is unavailable or to suggest a first action in an empty workspace. The status, next step, and controls should still make sense with images disabled.

## Preview

On the local frontend, open `/?preview=login`, `/?preview=api-unavailable`, or `/?preview=access-denied`. Try again leaves the outage preview and makes the normal connection attempt. After signing in, visit `/explore` without a selected identity, open AskAI, or use an unknown page address to check the missing-page screen.

## Assets

All illustrations are in `src/assets/illustrations/`. Export the robot poses as transparent WebP. The reference for the four new poses is `hero.webp`. The small AskAI icon is a vector in `src/components/brand/RobotIcon.vue` so its eyes stay legible in the toolbar.

The built-in image generator used this shared prompt followed by one pose per image.

Use case: identity-preserve. Image 1 is the character reference. Render a new pose of this exact original Unhiro mascot as a polished 3D app illustration on a genuinely transparent background. Match its white ceramic armor, round helmet, navy glass visor, two cyan luminous eyes, blue glowing U on the chest, little gold cape pins, heroic flowing vermilion red cape, gorgeous blue light and warm sunset rim lighting. Keep the proportions, high-end animated film render style and materials. Clear, playful silhouette that reads at small sizes. Square format, subject centered, near edge-to-edge with a small transparent safety margin. No scenery, floor, ground shadow, particles, writing or other logos.

- `disconnected.webp` — Playful lost connection scene. Full body, the robot is floating weightlessly with knees bent, cape trailing behind to the right. The robot is looking down, head tilted in adorable puzzlement at a pair of disconnected chunky blue ethernet cable plugs, one held up in each hand, both pointed toward one another in front of its chest, with a clear gap between the tips. The dark blue cords hang down in loose curly loops on either side of the robot. One tiny amber electrical spark in the gap. A whimsical tech mishap, endearing, not sad or damaged.
- `investigate.webp` — Full body, three-quarter angle. The robot is floating in the air leaning forward, cape flying out behind to the right, one hand on its hip, the other hand holding a large shiny magnifying glass in front of one eye, which appears enlarged comically through the lens. A curious tiny detective eagerly inspecting something, looking toward viewer. Keep both cyan eyes visible.
- `hello.webp` — Portrait from chest up facing the viewer directly, with an excited welcoming little wave, one small armored hand raised on viewer's right, palm open. Helmet with bright friendly cyan eyes dominates, red cape just visible over shoulders and blue U on chest. Compact framing suitable for a chat avatar. Clean silhouette including the raised hand.
- `locked.webp` — Full body, hovering in the air, cape floating behind to the right, gently hugging an oversized shiny closed blue padlock in both arms like a guardian protecting it, head tilted, looking at the viewer. Big simple keyhole and silver shackle on the lock, sweet and friendly. No keys.
