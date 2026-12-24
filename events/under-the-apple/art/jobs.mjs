// Список картинок ивента в порядке истории (docs/art/UNDER_THE_APPLE_ART.md, раздел 5) → промты prompts/<ключ>.txt.
//   node events/under-the-apple/art/jobs.mjs   — пересобрать файлы промтов из этого списка (ручные правки делать здесь)
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const R = 'art/refs/event/', P = 'public/icons/images/heroes/';
// выбранные кадры, на которые опираются следующие (место этапа, бегун, эталон урны)
export const BASE = { urn: 'events/under-the-apple/art/raw/earnest-v1.png', runner: 'events/under-the-apple/art/raw/sel/runner.png' };
export const placeRef = (n) => `events/under-the-apple/art/raw/sel/place-${n}.png`;

const URN = [`${R}urn/urn.png | exact game design of the urn (8 views): keep shape, lid, relief and legs`, `${BASE.urn} | approved drawing of the urn: draw it exactly like this`];
const RUNNER = [`${BASE.runner} | approved character sheet of the runner (the player): same coat, hat and faceless look`];
const hero = (sheet, card, name) => [`${R}heroes/${sheet}.png | exact game design of ${name} (model views): keep silhouette, costume, weapon and colors`, `${P}${card}_card.webp | official portrait of ${name}: face, colors and drawing manner`];
const prop = (n, what) => `${R}props/${n}.png | game model of ${what}: keep its design`;
const KRILL = 'events/under-the-apple/art/raw/sel/krill-ref.png | approved drawing of Mo & Krill (outro-1): Krill is the SMALL hunched figure next to Mo — copy his look exactly';
const STYLE = `${P}bebop_card.webp | style reference only: drawing manner, line and color`;

// key, size, transparent, refs[], text (кадры: @style; вырезки: @cutout; с урной — @urn)
export const JOBS = [
  // ---- А1. урна, бегун, шапка, пролог
  { key: 'earnest-grumpy', size: '1024x1024', t: true, edit: BASE.urn, refs: [URN[0]], text: `Edit only the pose: the little legs are crossed, the urn body is turned away from the viewer, the lid is pressed down tight, the teal glow almost out. Keep the urn design, colors, line and drawing manner exactly the same. Transparent background.` },
  { key: 'earnest-pleased', size: '1024x1024', t: true, edit: BASE.urn, refs: [URN[0]], text: `Edit only the pose: the urn sits on the edge of a small wooden crate, little legs dangling and swinging, lid slightly lifted, an even warm teal glow. Keep the urn design, colors, line and drawing manner exactly the same. Transparent background (the crate may stay, nothing else).` },
  { key: 'earnest-whisper', size: '1024x1024', t: true, edit: BASE.urn, refs: [URN[0]], text: `Edit only the pose: the urn leans toward the viewer on tiptoe, the lid is opened a crack and a thin wisp of teal light curls out like a whisper. Keep the urn design, colors, line and drawing manner exactly the same. Transparent background.` },
  { key: 'earnest-scared', size: '1024x1024', t: true, edit: BASE.urn, refs: [URN[0]], text: `Edit only the pose: the urn has jumped in fright, knees pressed together, the lid has popped off and floats above, teal light splashes out of the open neck. Keep the urn design, colors, line and drawing manner exactly the same. Transparent background.` },
  { key: 'earnest-proud', size: '1024x1024', t: true, edit: BASE.urn, refs: [URN[0]], text: `Edit only the pose: wide proud stance, the lid tilted rakishly like a top hat, teal light beaming upward from the neck. Keep the urn design, colors, line and drawing manner exactly the same. Transparent background.` },
  { key: 'runner', size: '1536x1024', refs: [STYLE], text: `@cutout
Character sheet of the player character "the runner": a faceless figure in a long dark trench coat and a wide-brimmed fedora, the face always hidden in shadow under the hat brim (no visible face, no eyes), gloves, sturdy boots, a slim build that could be anyone. Three full-body views side by side on a plain mid-grey background: front, side, back. Same character in all three. Plain grey background instead of transparent.` },
  { key: 'hero', size: '1920x640', refs: [...URN, ...RUNNER, prop('street-grate', 'the street manhole/grate'), prop('street-lamp', 'the street lamp'), prop('soul-gem', 'soul light (color and glow of souls)')], text: `@style
@urn
Wide cinematic banner, a night street of the occult city shown in cross-section. On the RIGHT side an open manhole: a fountain of liquid teal soul-light ("a little spring") gushes UP out of it and lights the wet cobblestones; the urn stands next to the manhole on its little legs. Below the pavement, cut-away tunnels and pipes descend into the dark. The LEFT 55% of the image is calm and dark (quiet night facade, fog) to leave room for a title and buttons. Keep everything important away from the edges.` },
  { key: 'hero-mobile', size: '1024x1024', refs: [...URN, prop('street-grate', 'the street manhole/grate'), prop('soul-gem', 'soul light')], text: `@style
@urn
Square version of the banner: the same open manhole with a teal soul-light spring gushing up and the urn standing beside it, all in the UPPER half of the image; the LOWER half fades into dark wet street and shadow, calm and empty for text.` },
  { key: 'comic-prologue-1', size: '1200x900', refs: [prop('oracle-building', 'the New York Oracle newspaper building'), prop('oracle-sign', 'the Oracle sign shape (draw it without letters)'), prop('street-lamp', 'the street lamp'), prop('car-1', 'a 1940s car'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Comic panel. Evening crossroads in front of the New York Oracle newspaper building: from three manholes glowing teal jets of soul-light shoot upward. Passers-by in 1950s coats recoil, a policeman holds on to his cap. Wet asphalt reflects the teal and amber light.` },
  { key: 'comic-prologue-2', size: '1200x900', refs: [...URN, ...RUNNER, prop('street-grate', 'the manhole'), STYLE], text: `@style
@urn
Comic panel. The urn stands on a stone parapet beside an open manhole and impatiently stamps one little foot; the runner (faceless figure in trench coat and fedora) reaches out both hands toward it. Teal soul-light glows up from the manhole.` },
  // ---- этап 1. Туннели Крыс
  { key: 'place-1', size: '1200x675', refs: [prop('sewer-pipe-1', 'sewer pipes'), prop('sewer-pipe-2', 'sewer pipes'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Location, no people and no urn: a brick smugglers' tunnel under the city. Game-style pipes along the walls, crates and barrels, makeshift lanterns, rat holes in the brickwork, a little stream of glowing teal soul-light running along the floor. Nothing important near the edges.` },
  { key: 'comic-stage-1', size: '1200x900', edit: 'events/under-the-apple/art/raw/comic-stage-1-v1.png', refs: [KRILL, ...hero('mo-krill', 'digger', 'Mo & Krill')], text: `Edit only Krill, the smaller of the pair: redraw him to match the approved Krill exactly — a small hunched goblin-like mole-man with grey-green skin, long black messy hair, pointed ears, purple overalls with a brown utility belt and a shovel, NOT a normal human, NOT a woman, no tommy gun. Keep Mo, the runner, the urn, the tunnel, framing, light and palette exactly the same. Scene: Mo & Krill block the way of the runner, a lantern shines into his face.` },
  { key: 'meet-1-mo-krill', size: '1200x900', edit: 'events/under-the-apple/art/raw/meet-1-mo-krill-v1.png', refs: [KRILL, ...hero('mo-krill', 'digger', 'Mo & Krill')], text: `Edit only Krill, the smaller of the pair: redraw him to match the approved Krill exactly — a small hunched goblin-like mole-man with grey-green skin, long black messy hair, pointed ears, purple overalls with a brown utility belt and a shovel, NOT a normal human, NOT a woman, no tommy gun. Keep Mo, the runner, the urn, the tunnel, framing, light and palette exactly the same. Krill squints at the runner with distrust while Mo reaches for the urn.` },
  { key: 'meet-1-vyper', size: '1200x900', place: 1, refs: [...URN, ...RUNNER, ...hero('vyper', 'kali', 'Vyper')], text: `@style
@urn
Close-up comic panel. Vyper hangs upside down out of a pipe and beckons the runner to follow; behind her rats are scurrying away.` },
  { key: 'meet-1-underworld', size: '1200x900', place: 1, refs: [...RUNNER, ...hero('seven', 'gigawatt', 'Seven'), ...hero('calico', 'nano', 'Calico'), ...hero('yamato', 'yamato', 'Yamato')], text: `@style
Comic panel. Seven, Calico and Yamato sit behind a crate playing cards under a dim lamp in the tunnel; all three turn at once to look at the runner.` },
  { key: 'outro-1', size: '1200x900', place: 1, refs: [...hero('mo-krill', 'digger', 'Mo & Krill'), prop('soul-gem', 'soul light')], text: `@style
Comic panel. The rats have stepped aside. Mo points at a smugglers' storeroom washed out by soul-light: crates float in glowing teal water, and the current flows away under an iron grate.` },
  // ---- этап 2. Под Медвежьей ямой
  { key: 'place-2', size: '1200x675', refs: [prop('lash-ring', 'the fighting ring'), prop('street-grate', 'iron grate'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Location, no people and no urn: a stone drain under the fighting arena, view from below looking up: through an iron grate in the ceiling comes yellow light and the shadows of a crowd; at the bottom a shimmering teal soul-light puddle.` },
  { key: 'comic-stage-2', size: '1200x900', edit: 'events/under-the-apple/art/raw/comic-stage-2-v1.png', refs: ['events/under-the-apple/art/raw/meet-2-wraith-v1.png | approved drawing of Wraith: copy her look exactly', ...hero('wraith', 'wraith', 'Wraith')], text: `Edit only Wraith (the woman at the ropes shuffling cards): she must look like the approved Wraith — dark brown skin, dark hair under the black fedora with a pink band, white collar and pink bow, dark coat. Not pale, not white-haired. Keep Lash, Bebop, the ring, the crowd, framing, light and palette exactly the same.` },
  { key: 'meet-2-bebop', size: '1200x900', place: 2, refs: ['art/refs/event/heroes/bebop-ingame.png | IN-GAME SCREENSHOT of Bebop from Alex: the main reference for his build, arms and colors', ...URN, ...hero('bebop', 'bebop', 'Bebop')], text: `@style
@urn
Close-up comic panel. Bebop exactly as in the in-game screenshot: a lanky medium-built scrap robot (NOT huge, NOT bulky, NOT childlike), small orange dome head with green goggle eyes, round orange chest with a beige round hatch, khaki baggy trousers tied with a rope, thin legs with a bead anklet. His RIGHT arm is a normal humanoid metal arm with a hand. His LEFT arm is a big orange armored arm ending in a heavy spiked iron wrecking-ball mace. No hook, no gatling cannon. He sits on the edge of the ring after the fight and, with his humanoid right hand, gently sets the urn down on its little legs; the mace arm rests on the floor; beside him a drop of soul-light drips and he looks away from it.` },
  { key: 'meet-2-lash', size: '1200x900', place: 2, refs: [...URN, ...RUNNER, ...hero('lash', 'lash', 'Lash'), prop('lash-ring', 'the ring')], text: `@style
@urn
Close-up comic panel. Lash poses under a spotlight with one foot on the ring rope, pointing at himself; the urn is delighted (little legs hopping), the runner covers his face with a hand.` },
  { key: 'meet-2-wraith', size: '1200x900', place: 2, refs: [...RUNNER, ...hero('wraith', 'wraith', 'Wraith')], text: `@style
Close-up comic panel. Wraith at a bookmaker's table, playing cards fanned in the air, looking over the cards, offering the runner a deal.` },
  { key: 'outro-2', size: '1200x900', place: 2, refs: [...URN, ...RUNNER], text: `@style
@urn
Comic panel. The runner's gloved hand pulls a soaked note with a red wax seal out of the glowing drain; the urn recoils - it recognizes it. No readable letters on the note.` },
  // ---- этап 3. Подвал Марбл-Хилл
  { key: 'place-3', size: '1200x675', refs: [prop('asylum-lamp', 'the asylum ceiling lamp'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Location, no people and no urn: a hospital basement ward: tiles, iron beds behind screens, a filing cabinet, a single hanging lamp, a teal glow rising from a floor drain.` },
  { key: 'comic-stage-3', size: '1200x900', place: 3, refs: ['events/under-the-apple/art/raw/comic-stage-3-v1.png | approved earlier version of THIS panel: copy Nurse Harrow, the glowing bag, the mood, light and palette, but NOT its composition', ...hero('harrow', 'nurse', 'Nurse Harrow')], text: `@style
Comic panel, recomposed: a slightly wider view so the WHOLE hospital bed fits in the frame — headboard, the full mattress and the footboard with its legs on the floor; nothing cuts the bed (no cabinet, no frame edge across it). The sleeping patient lies in it, his whole body visible under the blanket from head to feet. Nurse Harrow in a dark ward bends over him; her medical bag glows from inside on the floor or a stool beside the bed.` },
  { key: 'meet-3-harrow', size: '1200x900', place: 3, refs: [...hero('harrow', 'nurse', 'Nurse Harrow')], text: `@style
Close-up comic panel. Nurse Harrow in close-up, the heavy bag dragging her arm down, a finger to her lips: "hush".` },
  { key: 'meet-3-haze', size: '1200x900', place: 3, refs: [...RUNNER, ...hero('haze', 'haze', 'Haze')], text: `@style
Comic panel. Haze steps out of smoke at the head of a bed; above the sleepers hang fragments of dreams, and in each one the same door stands ajar.` },
  { key: 'meet-3-scholars', size: '1200x900', place: 3, refs: [...hero('paige', 'bookworm', 'Paige'), ...hero('mcginnis', 'engineer', 'McGinnis'), ...hero('baba', 'baba', 'Baba')], text: `@style
Comic panel. Paige, McGinnis and Baba lean over an open patient file on an operating table, arguing, lamp light from above.` },
  { key: 'outro-3', size: '1200x900', place: 3, refs: [STYLE], text: `@style
Comic panel, close-up of an old hospital file: a faded photograph whose face cannot be made out, a sketch of a door left ajar, teal light leaking from the crack. No readable writing.` },
  // ---- этап 4. Склепы Ван-Кортландта
  { key: 'place-4', size: '1200x675', refs: [prop('mausoleum', 'the mausoleum'), prop('tombstone', 'tombstone'), prop('church-stone', 'gravestone'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Location, no people and no urn: a night cemetery with game-style mausoleums and gravestones, fog, an open empty grave, teal soul-light springs breaking through between the stones.` },
  { key: 'comic-stage-4', size: '1200x900', edit: 'events/under-the-apple/art/raw/comic-stage-4-v1.png', refs: ['art/refs/event/heroes/graves-ingame.png | OFFICIAL ART of Graves from Alex: how she HOLDS the zombie hand'], text: `Edit only one detail: the big severed zombie arm (dark green-grey skin, long clawed fingers, glowing acid-green outline) is not floating: Graves HOLDS it in her own hand, gripping it by the wrist like a weapon or a staff, as in the official art. Her outstretched hand now holds the zombie arm by the wrist, its fingers pointing toward the runner. Remove the floating hand. Keep Graves' face, hair, clothes and jar, the runner with the urn, the cemetery, framing, light and palette exactly the same.` },
  { key: 'meet-4-graves', size: '1200x900', edit: 'events/under-the-apple/art/raw/meet-4-graves-v1.png', refs: ['art/refs/event/heroes/graves-ingame.png | OFFICIAL ART of Graves from Alex: how she HOLDS the zombie hand'], text: `Edit only one detail: the big severed zombie arm (dark green-grey skin, long clawed fingers, glowing acid-green outline) is not floating: Graves HOLDS it in her own hand, gripping it by the wrist like a weapon or a staff, as in the official art. She sits on the gravestone holding the zombie arm by the wrist and raises it up beside her head, its clawed fingers leaning toward her ear as if whispering. Remove the floating hand. Keep Graves' face, hair, clothes and jar, the dead peeking out of the ground, the cemetery, framing, light and palette exactly the same.` },
  { key: 'meet-4-geist', size: '1200x900', place: 4, refs: [...hero('geist', 'spectre', 'Lady Geist')], text: `@style
Close-up comic panel. Lady Geist in the fog with her ghostly blade; the blade strains toward a soul-light spring and she holds it back with effort.` },
  { key: 'meet-4-returned', size: '1200x900', place: 4, refs: [...RUNNER, ...hero('victor', 'frank', 'Victor'), ...hero('mina', 'vampirebat', 'Mina'), ...hero('vindicta', 'hornet', 'Vindicta')], text: `@style
Comic panel. Victor, Mina and Vindicta at the doors of a mausoleum greet the runner like an old acquaintance.` },
  { key: 'outro-4', size: '1200x900', place: 4, refs: [...URN], text: `@style
@urn
Comic panel. An empty coffin with the dent where a notebook lay; glowing footprints lead away from it across wet grass toward the distant lights of Central Park. The urn has gone quiet, its glow almost out.` },
  // ---- этап 5. Затопленный коллектор
  { key: 'place-5', size: '1200x675', refs: [prop('sewer-pipe-1', 'sewer pipes'), prop('sewer-beast', 'the sewer beast (only a huge vague shadow under water)'), prop('soul-gem', 'soul light'), STYLE], text: `@style
Location, no people and no urn: a huge arched sewer collector flooded with sea water, glowing runes on the walls, a large shadow barely visible under the water.` },
  { key: 'comic-stage-5', size: '1200x900', edit: 'events/under-the-apple/art/raw/comic-stage-5-v1.png', refs: ['art/refs/event/heroes/viscous-ingame.png | IN-GAME SCREENSHOT of Viscous from Alex: the only reference for his look'], text: `Edit only Viscous (the green figure waist-deep in the water). Redraw him: Viscous exactly as in the in-game screenshot: a tall humanoid body made entirely of bright lime-green translucent jelly, glossy with a light rim; a round smooth jelly head of the same green with just two small black dot eyes and no other face; a dark charcoal rubber collar ring around the neck; dark charcoal heavy gloves and dark boots; a bulky dark charcoal gun. NO dark helmet, NO diving helmet, NO human face, NO tanks on the back. Same pose: waist-deep, one arm stretched out toward the dark shadow on the left, shielding the runner. Keep the runner holding the urn above his head, the shadow, the sewer, framing, light and palette exactly the same.` },
  { key: 'meet-5-viscous', size: '1200x900', edit: 'events/under-the-apple/art/raw/meet-5-viscous-v1.png', refs: ['art/refs/event/heroes/viscous-ingame.png | IN-GAME SCREENSHOT of Viscous from Alex: the only reference for his look'], text: `Edit only Viscous. Redraw him: Viscous exactly as in the in-game screenshot: a tall humanoid body made entirely of bright lime-green translucent jelly, glossy with a light rim; a round smooth jelly head of the same green with just two small black dot eyes and no other face; a dark charcoal rubber collar ring around the neck; dark charcoal heavy gloves and dark boots; a bulky dark charcoal gun. NO dark helmet, NO diving helmet, NO human face, NO tanks on the back. Same pose: he rises out of the water and holds out his jelly hand to the runner; small debris (wood chips, a bolt) floats inside his translucent body. Keep the runner in the foreground, the sewer, framing, light and palette exactly the same.` },
  { key: 'meet-5-kelvin', size: '1200x900', place: 5, refs: [...hero('kelvin', 'kelvin', 'Kelvin')], text: `@style
Close-up comic panel. Kelvin presses his palm to the glowing runes, they answer him, the water around freezes, he is trying to remember.` },
  { key: 'meet-5-creatures', size: '1200x900', place: 5, refs: [...URN, ...RUNNER, ...hero('ivy', 'tengu', 'Ivy'), ...hero('silver', 'werewolf', 'Silver'), ...hero('rat-king', 'ratking', 'Rat King')], text: `@style
@urn
Comic panel. Ivy, Silver and Rat King on a dry ledge above the water, three pairs of glowing eyes; the runner with the urn below them.` },
  { key: 'outro-5', size: '1200x900', place: 5, refs: [STYLE], text: `@style
Comic panel. The water drains away in a whirlpool, the runes line up into a path, and deep below stone gates can be seen.` },
  // ---- этап 6 и концовки
  { key: 'place-6', size: '1200x675', refs: [prop('park-lantern', 'Central Park lantern'), prop('soul-gem', 'soul light'), `${R}patrons/shrine-king.png | stonework mood of the patron shrines`, STYLE], text: `@style
Location, no people and no urn: a cave beneath the roots of the park: round stone gates, a cracked altar before them, the strongest spring of teal soul-light bursting from the crack.` },
  { key: 'comic-final', size: '1200x900', place: 6, refs: [...URN, ...RUNNER, `${R}patrons/hidden-king.png | game design of the Hidden King: horns, cloak, golden hands`, `${R}patrons/archmother.png | game design of the Archmother: statue mask, rays crown`], text: `@style
@urn
Comic panel. The runner with the urn before the altar; out of the crack loom the Hidden King (amber light, on the LEFT) and the Archmother (blue light, on the RIGHT).` },
  { key: 'outro-6', size: '1200x900', place: 6, refs: [...URN], text: `@style
@urn
Comic panel. The urn sits on the altar with its little legs dangling and stamps a seal onto a report; from the crack a single bright spirit drifts upward.` },
  { key: 'comic-epilogue-king', size: '1200x900', place: 6, refs: [...URN, ...RUNNER, `${R}patrons/hidden-king.png | game design of the Hidden King`], text: `@style
@urn
Comic panel. The crack darkens and sinks into shadow; on the wall a huge horned silhouette; the runner walks away, the urn looks back over its shoulder.` },
  { key: 'comic-epilogue-mother', size: '1200x900', place: 6, refs: [`${R}patrons/archmother.png | game design of the Archmother`, `${R}patrons/archmother-body.png | Archmother body`], text: `@style
Comic panel. The crack is overgrown with smooth blue crystal, the soul springs are frozen into glass droplets, above them the silhouette of outstretched arms.` },
  // ---- Б. если останется время
  { key: 'side-king', size: '1024x1536', refs: [`${R}patrons/hidden-king.png | game design of the Hidden King`, `${R}patrons/shrine-king.png | his shrine`, STYLE], text: `@style
The Hidden King from the game model, bust portrait, amber smoke; face and antlers in the upper third.` },
  { key: 'side-mother', size: '1024x1536', refs: [`${R}patrons/archmother.png | game design of the Archmother`, `${R}patrons/archmother-body.png | body`, STYLE], text: `@style
The Archmother from the game model, bust portrait, a composition paired with the Hidden King's, cold blue light.` },
  { key: 'crest-king', size: '1024x1024', t: true, refs: [`${R}patrons/hidden-king.png | Hidden King design`, STYLE], text: `@cutout
Emblem: antlers and a golden hand, art-deco brass badge, flat and readable at 64 px.` },
  { key: 'crest-mother', size: '1024x1024', t: true, refs: [`${R}patrons/archmother.png | Archmother design`, STYLE], text: `@cutout
Emblem: a radiant crown of rays and open palms, art-deco silver-blue badge, a pair to the antlers-and-hand emblem, flat and readable at 64 px.` },
  { key: 'map', size: '1024x1536', refs: [placeRef(1), placeRef(3), placeRef(6), STYLE], text: `@style
Vertical cross-section of the city, 6 tiers of equal height from top to bottom: tunnels, the arena drain, a hospital basement, cemetery crypts, a flooded collector, stone gates under the park; one thread of teal soul-light runs through all of them. DARK, low-contrast, details only near the right edge - it is a background behind text.` },
  { key: 'spring', size: '1024x1024', t: true, refs: ["art/refs/event/props/soul-gem.png | game soul light: take ONLY its teal colour and inner glow, NOT its stone/crystal shape"], text: `@cutout
Currency icon "Springs": a single WATER DROP shape — round bottom, pointed tip on top, like a teardrop — made of glowing teal soul-light, saturated teal (#60cde3 family) with a bright highlight and a thin dark outline. NOT a stone, NOT a crystal, NOT an egg, NOT pale white. Simple bold shape, readable at 20 px, centered with empty margins.` },
  { key: 'family-underworld', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Emblem "Underworld": a brass knuckle and a playing card, round art-deco badge.` },
  { key: 'family-scholars', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Emblem "Scholars of the Occult": an open book and an eye, round art-deco badge.` },
  { key: 'family-returned', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Emblem "Returned from Beyond": a bony hand from the earth and a small flame, round art-deco badge.` },
  { key: 'family-creatures', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Emblem "Not Quite Human": a paw and a tentacle inside a circle, round art-deco badge.` },
  { key: 'reward-title-runner', size: '1024x1024', t: true, refs: URN, text: `@cutout
@urn
Reward badge "Runner of the Coven": a brass plaque with the urn running on its little legs.` },
  { key: 'reward-frame-brass', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Reward: a miniature brass card frame with rivets, empty middle.` },
  { key: 'reward-badge-spring', size: '1024x1024', t: true, edit: 'events/under-the-apple/art/raw/reward-badge-spring-v1.png', refs: ['events/under-the-apple/art/raw/sel/spring.png | the approved Springs currency icon: copy this teal water drop exactly'], text: `@cutout
Edit only the center: replace the pale stone with the teal water drop from the reference (round bottom, pointed tip on top, saturated teal, bright highlight, thin dark outline), drawn as enamel. NOT a stone, NOT a crystal, NOT pale. Keep the round pin, its brass rim, the orange-black enamel ring, the size and the transparent background exactly the same.` },
  { key: 'reward-plate-sewer', size: '1024x1024', t: true, refs: [prop('street-grate', 'manhole')], text: `@cutout
Reward: a cast-iron manhole cover with a brass rim.` },
  { key: 'reward-frame-spring', size: '1024x1024', t: true, refs: [prop('soul-gem', 'soul light')], text: `@cutout
Reward: a card frame with a teal soul-light spring flowing around it, empty middle.` },
  { key: 'reward-egg-earnest', size: '1024x1024', t: true, refs: URN, text: `@cutout
@urn
Reward: the urn standing inside the window of a slot-machine reel (a brass reel window frame).` },
  { key: 'reward-title-mclusky', size: '1024x1024', t: true, refs: [STYLE], text: `@cutout
Reward badge: a clerk's plaque with a worn seal, a quill and a cracked door.` },
];

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replace(/\\/g, '/').replace(/^([a-z]):/i, (m) => m.toUpperCase()) || process.argv[1]?.endsWith('jobs.mjs')) {
  mkdirSync(join(HERE, 'prompts'), { recursive: true });
  for (const j of JOBS) {
    const refs = [...(j.place ? [`${placeRef(j.place)} | the approved location of this stage: same set, lighting and palette`] : []), ...(j.refs || [])];
    writeFileSync(join(HERE, 'prompts', j.key + '.txt'), [...refs.map((r) => '@ref ' + r), j.text].join('\n') + '\n');
  }
  console.log('промтов:', JOBS.length);
}
