# Rusteze Racing | Kari Motor Speedway

Extract the whole Kari-Motor-Speedway folder. For solo play, open index.html in a current desktop browser with hardware acceleration and WebGL 2. Keep the assets, runtime and styles directories beside index.html.

## Play with friends

## Deploy on Vercel

The site can run its multiplayer endpoint as a Vercel WebSocket Function; no local `npm start` is needed for the deployed site. Vercel's current WebSocket Functions require Fluid Compute and close connections when a function reaches its plan's maximum duration. See [Vercel's WebSocket guide](https://vercel.com/docs/functions/websockets).

1. In Vercel, add an Upstash Redis database from **Storage** and copy its TLS connection URL (`rediss://...`).
2. Add that URL as the `REDIS_URL` environment variable for the Vercel environments you deploy (Production, and Preview if needed). Keep it secret; do not put it in browser code or commit it.
3. Push this repository to the Git branch connected to your Vercel project. Vercel deploys the static game and the `/api/ws` WebSocket Function together.
4. Open your deployed site, choose **Friends**, create a room and share the site URL and room code. Friends join the same URL with the code.

The function uses Redis Pub/Sub and shared room records so players can connect to different Vercel Function instances. Enable Fluid Compute in the Vercel project settings. The function remains at the Hobby limit of 300 seconds in [vercel.json](./vercel.json); clients proactively renew their socket before that limit and resume the same authenticated player session, including during a race. A temporary disconnect reserves the player and grid slot for 90 seconds by default. No Vercel or Upstash plan upgrade is required. `RECONNECT_GRACE_MS` and `ROOM_SNAPSHOT_INTERVAL_MS` can be set as server-side environment variables to adjust the reservation and Redis snapshot intervals. Redis room and event keys are isolated by Production, Preview and local environment.

## Run locally

Install Node.js dependencies with `npm install`, run `npm start`, then open `http://localhost:8000`. Share that address with friends on the same network. For local solo play, opening index.html directly still works.

Select **Friends**, create a room and share the six-character code. Friends enter the same code to join; the room host starts the race when everyone is ready. Races support up to 15 players and use the host's lap, time-of-day and driving settings. Solo play still works offline by opening index.html directly.

Choose a driver, drag to turn, tap for a reaction, or choose View kart. Click **2.30 km ↗** to inspect all 15 turns. Day is the default. The setup button next to Start Race selects 1, 3 or 5 laps, the total driver count (default 20 including you), rival pace, driving assistance, traction control and graphics quality. Traction control is on by default and cuts throttle when the rear wheels spin; its intervention is stronger with Driving Assist enabled. Solo is a time trial. First place against rivals triggers the victory sequence.

AI rival names are shuffled from the supplied driver roster for each new race, so the name assigned to the strongest rival can change.

| Input | Action |
| --- | --- |
| W or Up | Accelerate |
| S or Down | Brake, then reverse at rest |
| A and D or arrows | Steer |
| C | Cycle chase, cockpit, shoulder and elevated cameras |
| V or the pulse icon | Toggle tyre loads and acceleration |
| [ and ] or the − and + buttons | Move brake bias rearward or forward by one percentage point |
| F | Toggle a clean race view with the HUD hidden |
| Hold B | Look behind |
| R | Recover with a two-second penalty |
| H, M | Horn, mute |
| Escape or P | Pause or resume |

The six-speed gearbox shifts automatically. Use the shoulder camera to see the pedals and shift lever. Driving Assist starts off. Brake before Turn 1 and ease back onto the throttle as you unwind the steering. Enable Driving Assist in Race setup for corner braking help; steering and throttle always stay under your control. Off-track dirt reduces grip, but still allows you to steer back onto the road. A standard gamepad uses the left stick for steering, RT for throttle and LT for braking.

## Reading the kart

Try chase view through the first two turns, then press C for the driver’s view. The torso moves outward under cornering load, the head turns toward the exit and the arms bend to keep the hands on the controls. The driver pitches forward under braking. Upper-body motion feeds back into the tyre loads. Rival drivers have slightly different bracing responses.

Press V for the four contact loads in newtons. FL and FR are the front tyres, RL and RR the rears. The bars share a 1,050 N scale. Orange marks grip usage above 94% with at least 50 N on that tyre. LIFT indicates a gap above 0.1 mm. Positive lateral acceleration points right. Front brake bias starts at 59% and varies between 50% and 70% for the player. It controls the fraction of total brake torque sent to the front wheels. The setting lasts until the page reloads.

## Graphics

For close-ups select View kart and drag. Sunset gives long shadows, Day shows the road texture and Dawn lights the opposite side of the circuit. Press F while racing to hide or restore the HUD. C cycles cameras even in this view.

Auto and Detail add a local moving shadow map around the player by day. It uses lower-detail karts and the same driver joint transforms as the colour pass. Auto uses a 768-pixel moving map and Detail uses up to 2048 pixels. At night, in Fast mode, and when frame time is tight, cheaper contact shadows take over. Static track shadows are cached separately. The bright visor and metal use an approximate sky reflection. Surface wear at starts and braking zones is procedural and does not accumulate during a race.

## Performance

The simulation uses fixed 1/120 second steps. The FPS counter counts browser animation callbacks. Fast, Auto and Detail cap the rendering buffer at roughly 0.95, 1.65 and 4.15 megapixels respectively, subject to screen size and adaptive scaling. Try Fast on integrated graphics. The display refresh rate, browser power settings and GPU determine achievable frame rates.

The renderer batches static objects by sector, culls off-camera geometry, selects kart meshes by distance and reuses a directional shadow map until the time changes. The menu reuses the real circuit. Vegetation and asphalt use procedural textures. The bundled kart meshes and driver reference textures are carried forward from the existing game. Treat the portraits as personal data when sharing this folder.

## Development

The project uses plain JavaScript, WebGL 2, Canvas and Web Audio. Editing the source requires a local Node.js installation. No dependencies are downloaded.

- After changing track or scenery geometry, run `node bake.cjs` to regenerate the ground lighting in assets/sky-access.bin.
- Run `node build.mjs` after changes to src. The script checks syntax and replaces runtime/game.js atomically.
- Run `node build.mjs --check` to detect a stale bundle.
- Run `node tests/race.mjs` for circuit continuity, a 20-kart lap at all three difficulty settings, driver animation, recovery and gear changes.
- Run `node tests/multiplayer.mjs` to verify authenticated resume, race-time state restoration, generation-safe concurrent reconnects, lease expiry, duplicate finish handling and client renewal.
- For development over localhost run `python3 -m http.server 8000 --bind 127.0.0.1` from the project root.

The circuit centreline and collision widths live in src/circuit.js. The mesh, control tower and landscape are in circuit-mesh.js, paddock.js and landscape.js. Simulation runs independently of the renderer. The file list in build.mjs defines evaluation order. Asset scripts avoid cross-origin file restrictions when launching offline.

## Track and physics

The centreline follows the supplied 2048 × 1152 numbered Kari diagram. The hand-traced Bézier curves start at the timing stripe and run left towards T1. They are resampled at one-metre intervals using the previous nominal lap length of 2.30 km. The driving surface, barriers, NPCs, minimap and setup preview share the same geometry. The grey pit route on the diagram is shown for orientation only and is closed during races. The road uses the [FIA reference width for Kari](https://www.fia.com/sites/default/files/circuits_fia20261104.pdf#page=8) of 11 m (36.1 ft) uniformly around the lap, excluding kerbs. The flat layout, runoff, trackside features and lighting are approximations. No GPS survey or elevation measurements were available.

Planck handles planar motion and continuous collision detection for the karts and barriers. The vehicle code in src/dynamics.js calculates forces at each tyre, with separate front wheel speeds, a locked rear axle, Ackermann steering, rolling resistance, aerodynamic drag, a torque curve and shift interruption. Braking and cornering compete for grip. Each tyre samples the road, kerb or dirt; dirt remains slippery, with lower grip and more rolling resistance than the road. A separate four-coordinate model in src/balance.js solves vertical travel, nose pitch and roll at both axles at 480 Hz. Frame torsion couples the axles. Caster moves the front stub axles with steering. Tyre compression supports the kart, with zero tyre force in the air. Each wheel samples the 34 mm kerb independently. Lateral tyre force builds over a short rolling distance. There is no suspension linkage or differential.

The 620 N·m/degree torsional rate is the Rusteze design target. The 17-degree caster, 145 mm effective steering lever, 39 kg moving upper body, tyre stiffnesses, relaxation lengths and damping are modelling assumptions. The small-angle model covers upright driving. It omits rollover, detailed chassis deformation, temperature and wear. The combined-slip curve and cornering tests have not been fitted to actual tyre or on-track data.

The wheelbase is 1.052 m and the track width is 1.27 m. The assumed kart and driver mass is 178 kg, yaw inertia is 56 kg·m² and front brake bias is 59%. Mass, grip, inertia, braking and gearing are estimates that can be tuned in src/dynamics.js. The acceleration and braking tests report simulated values. Real kart telemetry is needed for calibration.

## Dynamics references

- [Development of a multibody model for go-karts considering frame flexibility](https://real.mtak.hu/209612/) informed the separation of front and rear roll.
- [TKART on caster adjustment](https://tkart.it/en/magazine/expert-advice/effects-caster-adjustments-kart) describes steering-induced jacking and inner rear unloading.
- [Terence Dove on driver posture](https://www.terencedove.com/p/lean-in-lean-out-who-cares) discusses different approaches to bracing during corners.
- [Chalmers, section 3.2.3](https://publications.lib.chalmers.se/records/fulltext/245616/245616.pdf#page=23) explains transient tyre force development.

## Open-source components

All dependencies are included locally. Licence texts are in vendor/*-LICENSE.

- [Planck.js 1.4.2](https://github.com/piqnt/planck.js) runs the rigid-body solver at 120 Hz.
- [Three.js r160](https://github.com/mrdoob/three.js) and [three-mesh-bvh 0.7.6](https://github.com/gkjohnson/three-mesh-bvh) trace rays from the ground into the static scene during the lighting bake. The BVH module imports the local Three.js file. The browser uses the resulting ambient occlusion map with rasterized WebGL 2 graphics and directional shadows. Ray tracing runs offline.
- [Ashima Arts and Stefan Gustavson's webgl-noise](https://github.com/ashima/webgl-noise) provides the 3D simplex noise used for terrain and cloud detail.
