# Where every asset comes from

Whatever is served or stored here has an origin and a licence that lets us give it away. Add a line here and in the credits of `README.md` in the same pull request as the file. Accepted: CC0, CC-BY (with its author), MIT. Heavy sources (scans, `.blend`, video) stay out of the repository.

## Downloaded, under a free licence

| Files | Origin | Licence |
|---|---|---|
| `client/assets/tex/`: `Tiles043`, `WoodFloor051`, `Concrete034`, `Metal032` | [ambientCG](https://ambientcg.com) | CC0 |
| `lawn` | ambientCG, Grass004 | CC0 |
| `corrugated_iron`, `metal_plate` | [Poly Haven](https://polyhaven.com) | CC0 |
| `plaster`, `asphalt`, `gravel`, `bark`, `undergrowth` | Poly Haven: painted_plaster_wall, asphalt_02, gravel_floor, bark_brown_02, forrest_ground_01 | CC0 |
| `client/assets/env/sky` | Poly Haven, kloofendal_48d_partly_cloudy_puresky | CC0 |
| `client/assets/models/players/*.glb` and their clothes | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), by `tools/characters/build.mjs` | MIT, notice in `client/assets/models/players/LICENSE.md` |
| Crouching, jumping and dying, in `moves.glb` | Quaternius, « Animated Base Character », [poly.pizza](https://poly.pizza/m/cwYvO5UauX) | CC-BY 3.0, Quaternius |
| `client/assets/models/guns/*.glb` | [Quaternius](https://quaternius.com), via poly.pizza | CC0 |
| `client/assets/sfx/*.wav` | [OpenGameArt](https://opengameart.org): bart, SpringySpringo, zer0_sol, BMacZero, qubodup, TinyWorlds, remaxim. `steps.wav` holds six footsteps, one every 15,600 samples: one file to ask for instead of six | CC0 |
| `client/assets/sfx/band/*.mp3`, the brass band of the « Trophée Ricard » | « [240525_154001_FR_Brass_band_in_public_garden](https://freesound.org/s/738124/) » by Kevin Luce (kevp888): the Fanfare de Nanterre plays « Bella ciao », a traditional tune. Cut, each beat stretched to fall on a gulp, by `tools/sound/band.mjs` | CC-BY 4.0, Kevin Luce |
| `docs/plans/` | [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps) | MIT, `docs/plans/LICENSE.md` |
| `vendor/` | [three.js](https://threejs.org) 0.170, by `tools/vendor-three.mjs` | MIT, `vendor/LICENSE-three` |

## Made from the above

| Files | How | Licence |
|---|---|---|
| `redconcrete`, `precast`, `emulsion`, `stonestrips`, `minerals` | `tools/textures/build.mjs`, from asphalt_05, plastered_wall_04, beige_wall_001, marble_01 (Poly Haven) and Concrete040 (ambientCG) | CC0 |
| `treeline` | `tools/textures/treeline.mjs`: a picture of the trees of the game | ours, bark and leaves CC0 |
| every `.ktx2` | `npm run pictures`, from the `.webp` beside it | that of its source |
| the lighter triangles in each `.glb` of `client/assets/models/players/` | `tools/characters/lighter.mjs`, from the same body | MIT, Microsoft |
| `client/assets/models/players/regions.webp` | `tools/characters/regions.mjs`: where the clothes and the hair are in the picture of each avatar | MIT, Microsoft |
| `client/assets/looks.webp` | `tools/characters/portraits.mjs`, pictures of the avatars | MIT, Microsoft |

## Made here

| Files | How |
|---|---|
| Map, furniture, signs, posters, drawn materials | `maps/src/`, `client/objects/`, `client/render/campus.js` and `textures.js`. The lipdub of 2010 and the clip « Computer Camp Love » were looked at, nothing was copied |
| `maps/src/rennes.map` | the campus of Rennes: its walls after the plans of [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps) (MIT), its roads, ways and trees after © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). Photos and videos of the school were looked at, nothing was copied |
| `maps/src/metz.map` | the campus of Metz: its walls after the plans of [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps) (MIT), its roads, ways, trees and lake after © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), the heights of its ground after the RGE ALTI of the [IGN](https://geoservices.ign.fr/) (Licence Ouverte 2.0). Photos and videos of the school were looked at, nothing was copied |
| `client/assets/light/`, `client/assets/sight*.bin.gz` | `npm run light`, `npm run sight` |
| `client/football/match.wasm` | `npm run football`, from `crates/football/` |
| Sounds that are not in `sfx/` | computed in `client/audio.js` |
| `client/assets/share.jpg`, what a message shows of the link | a picture of the game: the north entrance, high quality, from (800, 5350) looking towards -68, 11° up |
| `client/assets/icon-*.png` | the same entrance, from (1180, 5050) looking towards -90, 15° up |
| Exam questions, lines of the people | written for the game |

## Not free, known, kept on purpose

- `models/weapons.bin.gz`: Valve, from Counter-Strike 1.6. Decided by the owner of the repository. Do not add others: `AGENTS.md`.

## À éclaircir

| What | What is missing |
|---|---|
| `client/assets/listes/` (27 logos of student lists) | the agreement of the lists that drew them, or a word from the BDE |
| The Supélec logo, redrawn | belongs to CentraleSupélec; used as decoration, no agreement recorded |
| The 2007 map, whose layout ours comes from, and its original file in the git history | provided by the owner of the repository; the agreement of its authors is not recorded |
| The code itself | no `LICENSE` at the root: nobody may reuse it. For the owner to choose |

The lipdub and the dances are played from YouTube, in its own player: nothing is copied.
