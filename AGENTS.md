# AGENTS.md

## Rules

- **A new animal gets a page in the wildlife sketchbook.** Add an entry to `SPECIMENS` in
  `src/island/sketchbook.ts` with an id that matches the one passed to `spotAnimal`, and draw it
  into the atlas. New drawings go in rows seven and eight, drawn in code by `tools/drawings/row-seven.py`, and row nine, drawn by `tools/drawings/row-nine.py`.
- **Fit the moment.** Characters, text and visuals should follow the time of day, the season
  and special days, and the weather, including the visitor's real forecast. If a line mentions
  the sun, it shouldn't show in a downpour. Rare sightings keep to their conditions (`Outlook`
  in `scene/sightings.ts`).
- **Words:** the river game addresses the player as *you*, never Vincent. The companion is Eef: name her
  sparingly on the site, mostly *she*. One light joke per beat at most. Career text says "worked on" for
  team work.

## Good to know

- `public/models/*.glb` are build output: change the Python in `tools/models` and run
  `just models` (headless Blender; `just dev` runs it too). Never edit a GLB by hand.
- Blender's (east, north) is the scene's (x, −z): scripts write `V(x, 0, -y)`.
- Clickable = an ancestor with `userData.id` (a Blender custom property `id`), which the Picker
  resolves to its entry in `content.ts`.
- The order of objects in a GLB is up to Blender's exporter (5.3 sorts them by name, 5.1 didn't):
  look things up by name, id or tag, never by position or "the first one".
- Animals, sightings and the week's props are templates in the GLB, parked out of sight under a
  root tagged `fauna=<name>` or `holiday=<occasion>`, and brought out by the runtime.
- The pixel renderer draws small things only a few texels big, mostly outline. Check new
  visuals in the browser, at normal zoom and zoomed in.
- Preview a moment with query params: `?time=`, `?season=`, `?date=`, `?holiday=`,
  `?weather=` (and `&k=`, `&wind=`, `&temp=`), `?animal=`, `?vincent=`, `?companion=` (`=stroll` for a walk),
  `?meal=` (`breakfast`, `pasta`, `miso`, `curry`, `risotto`, `pizza`, `gourmet`; `&where=hut|fire`), `?walk=gluhwein` (`=together` for a walk without), `?coffee` (the two of them on the bench),
  `?play=snow` (a snowman, then snowballs; it brings its own snow), `?swim` (both in the sea: `scene/swim.ts`; `&beike=swim` and he comes in too), `?outfit=` (what they wear: `scene/wardrobe.ts`),
  `?vincent=surf` (on his board at the break east of the pier, with a swell of its own: `scene/surf.ts`),
  `?robot=` (the workshop robot out at a job, `leaves`, `sweep`, `shovel`, `beach`, `water`, `mow`, or its own time, `sea`, `stones`, `dance`: `scene/chores.ts`).
- Visitor progress lives in `localStorage` under `wingedsheep:*` (the journal is
  `wingedsheep:found`). When testing in the user's browser, put it back afterwards.
- `just sounds` reads the ElevenLabs key from `config.yaml`, which stays out of git.
