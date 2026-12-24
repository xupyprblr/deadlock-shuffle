// Готовый арт ивента «Под Проклятым Яблоком»: ключ → путь от корня сайта (public/). null — арта ещё нет, страница рисует заглушку.
// Сгенерировал и нарезал картинку — впиши путь сюда, больше ничего менять не нужно. Задание — docs/art/UNDER_THE_APPLE_ART.md.
export const DIR = 'img/events/under-the-apple/'; // пути ниже: DIR + 'имя.webp'
export const ART = {
  hero: DIR + 'hero.webp', // ключевой арт, шапка, 1920×640
  'hero-mobile': DIR + 'hero-mobile.webp', // то же для телефона, 900×900
  map: DIR + 'map.webp', // карта спуска, 1200×2400
  'place-1': DIR + 'place-1.webp', 'place-2': DIR + 'place-2.webp', 'place-3': DIR + 'place-3.webp', 'place-4': DIR + 'place-4.webp', 'place-5': DIR + 'place-5.webp', 'place-6': DIR + 'place-6.webp', // места этапов, 1200×675
  'comic-prologue-1': DIR + 'comic-prologue-1.webp', 'comic-prologue-2': DIR + 'comic-prologue-2.webp', // кадры новеллы, 1200×900
  'comic-stage-1': DIR + 'comic-stage-1.webp', 'comic-stage-2': DIR + 'comic-stage-2.webp', 'comic-stage-3': DIR + 'comic-stage-3.webp', 'comic-stage-4': DIR + 'comic-stage-4.webp', 'comic-stage-5': DIR + 'comic-stage-5.webp',
  'comic-final': DIR + 'comic-final.webp', 'comic-epilogue-king': DIR + 'comic-epilogue-king.webp', 'comic-epilogue-mother': DIR + 'comic-epilogue-mother.webp',
  'meet-1-mo-krill': DIR + 'meet-1-mo-krill.webp', 'meet-1-vyper': DIR + 'meet-1-vyper.webp', 'meet-1-underworld': DIR + 'meet-1-underworld.webp', // встречи со спутниками, 1200×900: meet-<этап>-<ключ варианта>
  'meet-2-bebop': DIR + 'meet-2-bebop.webp', 'meet-2-lash': DIR + 'meet-2-lash.webp', 'meet-2-wraith': DIR + 'meet-2-wraith.webp',
  'meet-3-harrow': DIR + 'meet-3-harrow.webp', 'meet-3-haze': DIR + 'meet-3-haze.webp', 'meet-3-scholars': DIR + 'meet-3-scholars.webp',
  'meet-4-graves': DIR + 'meet-4-graves.webp', 'meet-4-geist': DIR + 'meet-4-geist.webp', 'meet-4-returned': DIR + 'meet-4-returned.webp',
  'meet-5-viscous': DIR + 'meet-5-viscous.webp', 'meet-5-kelvin': DIR + 'meet-5-kelvin.webp', 'meet-5-creatures': DIR + 'meet-5-creatures.webp',
  'outro-1': DIR + 'outro-1.webp', 'outro-2': DIR + 'outro-2.webp', 'outro-3': DIR + 'outro-3.webp', 'outro-4': DIR + 'outro-4.webp', 'outro-5': DIR + 'outro-5.webp', 'outro-6': DIR + 'outro-6.webp', // развязки этапов, 1200×900
  earnest: DIR + 'earnest.webp', 'earnest-proud': DIR + 'earnest-proud.webp', 'earnest-scared': DIR + 'earnest-scared.webp', 'earnest-whisper': DIR + 'earnest-whisper.webp', 'earnest-pleased': DIR + 'earnest-pleased.webp', 'earnest-grumpy': DIR + 'earnest-grumpy.webp', // урна, 512×512, прозрачный фон
  'side-king': DIR + 'side-king.webp', 'side-mother': DIR + 'side-mother.webp', // силуэты сторон, 600×800
  'crest-king': DIR + 'crest-king.webp', 'crest-mother': DIR + 'crest-mother.webp', // эмблемы сторон, 256×256
  spring: DIR + 'spring.webp', // иконка «Роднички», 128×128
  'family-underworld': DIR + 'family-underworld.webp', 'family-scholars': DIR + 'family-scholars.webp', 'family-returned': DIR + 'family-returned.webp', 'family-creatures': DIR + 'family-creatures.webp', // эмблемы семейств, 256×256
  'reward-title-runner': DIR + 'reward-title-runner.webp', 'reward-frame-brass': DIR + 'reward-frame-brass.webp', 'reward-badge-spring': DIR + 'reward-badge-spring.webp', 'reward-plate-sewer': DIR + 'reward-plate-sewer.webp',
  'reward-frame-spring': DIR + 'reward-frame-spring.webp', 'reward-egg-earnest': DIR + 'reward-egg-earnest.webp', 'reward-title-mclusky': DIR + 'reward-title-mclusky.webp', // награды трека, 256×256
};
