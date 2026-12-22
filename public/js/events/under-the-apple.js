// Тестовый ивент «Под Проклятым Яблоком» (план — docs/EVENTS_PLAN.md, сценарий — docs/lore/EVENT_TEST_STORY.md).
// Один файл на сайт и на сервер: страница /event/ берёт отсюда тексты, Worker api/ — правила. Движок — engine.js.
// Герои вариантов — id из Deadlock API; составы семейств сверяет с events/hero-families.json тест scripts/test-api.mjs.
// Картинки лежат отдельно, в under-the-apple.art.js: пока арта нет, страница рисует заглушки.
export default {
  id: 'under-the-apple-test',
  title: { ru: 'Под Проклятым Яблоком', en: 'Beneath the Cursed Apple' },
  lead: {
    ru: 'Из люков Нью-Йорка бьют светящиеся роднички. Бери сборки на сайте, играй их в Deadlock и спускайся по следу до самых врат.',
    en: 'Glowing springs are bursting from New York’s manholes. Take builds here, play them in Deadlock and follow the trail down to the gate.',
  },
  // Даты теста назначает Алекс (ISO с часовым поясом). null — границы нет: ивент открыт, пока не назначим.
  start: null,
  end: null,
  currency: { ru: 'Роднички', en: 'Springs' },
  starPoints: [0, 100, 150, 250], // очки за этап по числу звёзд: сыграл / + победа / + затар собран полностью
  bonus: { points: 10, daily: 3 }, // за каждую новую сборку, забранную в игру, не больше трёх в день

  prologue: [
    {
      art: 'comic-prologue-1', who: { ru: 'New York Oracle, вечерний выпуск', en: 'New York Oracle, evening edition' },
      text: {
        ru: 'Из канализационных люков Манхэттена бьют светящиеся струи. Муниципальный ковен просит не трогать «роднички» руками и не пытаться их пить.',
        en: 'Glowing jets are bursting from manholes across Manhattan. The Municipal Coven asks citizens not to touch the “springs” and not to try drinking them.',
      },
    },
    {
      art: 'comic-prologue-2', who: { ru: 'Earnest, урна душ', en: 'Earnest, the Soul Urn' },
      text: {
        ru: 'Наконец-то бегун! Коллеги разъехались ловить брызги, а мне досталась причина. Я эти роднички уже видел: давным-давно, когда один самонадеянный господин по фамилии Макласки решил поболтать с Покровителями. Берите меня под мышку, аккуратно, я антиквариат. Все струйки текут вниз.',
        en: 'A runner, at last! My colleagues are off chasing splashes, and I got the cause. I have seen these springs before, long ago, when a presumptuous gentleman named McLusky decided to have a chat with the Patrons. Tuck me under your arm, gently, I am an antique. Every trickle runs down.',
      },
    },
  ],

  stages: [
    {
      id: 1, art: 'place-1', mood: 'earnest-grumpy', comic: 'comic-stage-1',
      title: { ru: 'Туннели Крыс', en: 'The Rat Tunnels' },
      intro: {
        ru: 'Роднички стекают в контрабандные туннели между боро. Пройти можно только с разрешения Туннельных Крыс, а Крысы не любят, когда в их трубы лезут без приглашения.',
        en: 'The springs drain into the smugglers’ tunnels between the boroughs. You pass only with the Tunnel Rats’ blessing, and the Rats dislike uninvited guests in their pipes.',
      },
      urn: {
        ru: 'Будьте вежливы. В прошлый раз, когда меня несли по этим трубам, я неделю пах сыростью.',
        en: 'Be polite. Last time I was carried through these pipes I smelled of damp for a week.',
      },
      options: [
        { key: 'mo-krill', heroes: [18], why: { ru: 'Хозяева туннелей: проведут, если гость докажет, что не за чужим добром.', en: 'They run the tunnels and will guide a guest who proves he is not after their goods.' } },
        { key: 'vyper', heroes: [58], why: { ru: 'Бегала этими ходами из каждой тюрьмы штата, и у половины Крыс перед ней должок.', en: 'Used these passages to escape every prison in the state, and half the Rats owe her.' } },
        { key: 'underworld', family: 'underworld', heroes: [2, 7, 10, 15, 16, 18, 27, 31, 58], title: { ru: 'Преступный Нью-Йорк', en: 'The Underworld' }, why: { ru: 'Свои среди своих: Крысы пропускают тех, кого знают по делам.', en: 'Among their own kind: the Rats let through those they know from past jobs.' } },
      ],
      outro: {
        ru: 'Крысы пропускают. Mo ворчит, что роднички размыли три их склада и все текут под Медвежью яму. «Сегодня там бой. Если светящаяся дрянь польётся на ринг, будет такое, чего Нью-Йорк ещё не видел».',
        en: 'The Rats let you through. Mo grumbles that the springs have flooded three of their stashes and all run beneath the Bear Pit. “There’s a fight tonight. If that glowing muck gets on the ring, New York will see something new.”',
      },
    },
    {
      id: 2, art: 'place-2', mood: 'earnest-pleased', comic: 'comic-stage-2',
      title: { ru: 'Под Медвежьей ямой', en: 'Beneath the Bear Pit' },
      intro: {
        ru: 'Под ареной стоки собирают роднички в мерцающую лужу, и бойцы наверху светятся и звереют. Сегодня снова Lash против Bebop, ставки принимает Wraith.',
        en: 'Below the arena the drains gather the springs into a shimmering pool, and the fighters above glow and go wild. It is Lash against Bebop again tonight, and Wraith is taking the bets.',
      },
      urn: { ru: 'Отвратительное место. Но публика восхитительна.', en: 'A dreadful place. The audience, however, is delightful.' },
      options: [
        { key: 'bebop', heroes: [15], why: { ru: 'Роднички могли бы оплатить лекарства мисс Шелли. Соблазн велик, но Bebop не берёт чужое.', en: 'The springs could pay for Miss Shelly’s medicine. Tempting, but Bebop does not take what is not his.' } },
        { key: 'lash', heroes: [31], why: { ru: 'Уверен, что светится и без родничков. Просто хочет выиграть красиво.', en: 'Certain he glows without any springs. He just wants to win in style.' } },
        { key: 'wraith', heroes: [7], why: { ru: 'Светящиеся бойцы ломают ей коэффициенты. Найти источник выгоднее, чем терять деньги.', en: 'Glowing fighters are wrecking her odds. Finding the source is cheaper than losing money.' } },
      ],
      outro: {
        ru: 'В стоке находится размокшая записка с печатью Муниципального ковена и фамилией «Макласки». Ниже адрес: палата одержимых Марбл-Хилл. Earnest: «Так его всё-таки лечили. Неудивительно».',
        en: 'In the drain lies a soggy note with the Municipal Coven’s seal and the name “McLusky”. Below it, an address: the ward for the possessed, Marble Hill. Earnest: “So they did treat him. No surprise there.”',
      },
    },
    {
      id: 3, art: 'place-3', mood: 'earnest-whisper', comic: 'comic-stage-3',
      title: { ru: 'Подвал Марбл-Хилл', en: 'The Marble Hill Basement' },
      intro: {
        ru: 'В подвале палаты одержимых больные во сне шепчут одно и то же имя. Nurse Harrow держит их боль в своей сумке, но в эту ночь сумка тяжелеет с каждым часом.',
        en: 'In the basement of the ward the patients whisper the same name in their sleep. Nurse Harrow keeps their pain in her bag, but tonight the bag grows heavier by the hour.',
      },
      urn: { ru: 'Медсестра Хэрроу святая. Немного пугающая, но святая.', en: 'Nurse Harrow is a saint. A slightly frightening one, but a saint.' },
      options: [
        { key: 'harrow', heroes: [87], why: { ru: 'Её пациенты, её подвал. Лечить будет жёстко.', en: 'Her patients, her basement. The treatment will be harsh.' } },
        { key: 'haze', heroes: [13], why: { ru: 'OSIC умеет входить в сны: узнает, что видят шепчущие.', en: 'OSIC knows how to walk into dreams and see what the whisperers see.' } },
        { key: 'scholars', family: 'scholars', heroes: [2, 8, 11, 12, 67, 76, 88], title: { ru: 'Учёные и маги', en: 'Scholars of the Occult' }, why: { ru: 'Разобрать старую карту больного: тут нужна голова, а не кулаки.', en: 'An old patient file needs a head, not fists.' } },
      ],
      outro: {
        ru: 'В карте полувековой давности Макласки значится бывшим клерком Ковена, одержимым идеей «поговорить с богами напрямую». Последняя запись врача: «Пациент утверждает, что оставил дверь открытой. Похоронен на Ван-Кортландте вместе с тетрадью».',
        en: 'The half-century-old file lists McLusky as a former Coven clerk obsessed with “speaking to the gods directly”. The doctor’s last entry: “Patient claims he left the door open. Buried at Van Cortlandt together with his notebook.”',
      },
    },
    {
      id: 4, art: 'place-4', mood: 'earnest-scared', comic: 'comic-stage-4',
      title: { ru: 'Склепы Ван-Кортландта', en: 'The Van Cortlandt Crypts' },
      intro: {
        ru: 'Ван-Кортландт-парк, где когда-то откопали руку лича. Роднички поднимаются здесь из могил, и мёртвые ворочаются. Голос лича шепчет Graves, что у Макласки был хороший почерк и ужасный вкус.',
        en: 'Van Cortlandt Park, where a lich’s hand was once dug up. Here the springs rise from the graves and the dead are restless. The lich’s voice whispers to Graves that McLusky had fine handwriting and dreadful taste.',
      },
      urn: { ru: 'Я ненавижу кладбища. Слишком много конкурентов.', en: 'I hate cemeteries. Far too much competition.' },
      options: [
        { key: 'graves', heroes: [76], why: { ru: 'Мёртвые её слушают, нужен только правильный вопрос.', en: 'The dead listen to her. She only needs the right question.' } },
        { key: 'geist', heroes: [4], why: { ru: 'Рядом с родничками Oathkeeper голоднее. Узнать, что его так манит, вопрос выживания.', en: 'Near the springs Oathkeeper grows hungrier. Learning what draws it is a matter of survival.' } },
        { key: 'returned', family: 'returned', heroes: [3, 11, 12, 60, 63, 64, 66], title: { ru: 'Вернувшиеся с того света', en: 'Returned from Beyond' }, why: { ru: 'Свои среди мёртвых.', en: 'At home among the dead.' } },
      ],
      outro: {
        ru: 'Могила Макласки пуста, тетради нет. Следы ведут к старому коллектору под Центральным парком. Earnest, очень тихо: «Ему так и не дали уйти. Обряд держит его до сих пор».',
        en: 'McLusky’s grave is empty, the notebook gone. The tracks lead to an old sewer main beneath Central Park. Earnest, very quietly: “They never let him leave. The rite still holds him.”',
      },
    },
    {
      id: 5, art: 'place-5', mood: 'earnest-grumpy', comic: 'comic-stage-5',
      title: { ru: 'Затопленный коллектор', en: 'The Flooded Main' },
      intro: {
        ru: 'Коллектор затоплен солёной водой, хотя моря рядом нет. Роднички тянут сюда что-то из Глубин: через Бермудские врата пришёл разведчик Противника. На стенах светятся руны, такие же, как на камне, с которым нашли Kelvin.',
        en: 'The main is flooded with salt water, though there is no sea nearby. The springs are drawing something from the Depths: a scout of the Adversary has come through the Bermuda gate. Runes glow on the walls, the same as on the stone found with Kelvin.',
      },
      urn: { ru: 'Держите меня выше. Ещё выше. Солёная вода не полезна для патины.', en: 'Hold me higher. Higher still. Salt water is not good for the patina.' },
      options: [
        { key: 'viscous', heroes: [35], why: { ru: 'Знает, как пахнет Противник, и не даст ему подняться выше.', en: 'Knows the smell of the Adversary and will not let it climb any higher.' } },
        { key: 'kelvin', heroes: [12], why: { ru: 'Руны ему знакомы, хоть он и не помнит откуда. Может, здесь вспомнит.', en: 'He knows these runes, though not from where. Perhaps he will remember here.' } },
        { key: 'creatures', family: 'creatures', heroes: [1, 15, 18, 20, 35, 69, 79, 80, 81, 84], title: { ru: 'Не-люди', en: 'Not Quite Human' }, why: { ru: 'Под водой человеку делать нечего.', en: 'Underwater is no place for a human.' } },
      ],
      outro: {
        ru: 'Разведчик уходит обратно в глубину. Руны складываются в слова обряда Макласки: это не заклинание призыва, а приглашение, и адресовано оно обоим Покровителям сразу. Вода уходит туда, где под парком спят врата.',
        en: 'The scout slips back into the deep. The runes form the words of McLusky’s rite: not a summoning but an invitation, addressed to both Patrons at once. The water drains toward the gate sleeping beneath the park.',
      },
    },
    {
      id: 6, art: 'place-6', mood: 'earnest-proud', comic: 'comic-final', final: true,
      title: { ru: 'У врат под Центральным парком', en: 'At the Gate beneath Central Park' },
      intro: {
        ru: 'Там, где первый Маэлстрём открыл врата, стоит забытый алтарь Макласки. Трещина в нём светится, и в ней видны две тени: рогатая с жёлтыми глазами и расколотая маска в синем огне. Обе предлагают одно: «Закрой приглашение от моего имени».',
        en: 'Where the first Maelstrom opened the gate stands McLusky’s forgotten altar. Its crack glows, and two shadows move inside: one horned with yellow eyes, one a broken mask in blue fire. Both offer the same thing: “Close the invitation in my name.”',
      },
      urn: { ru: 'Решайте сами. Я урна, а не советник. Хотя советы у меня отличные.', en: 'Decide for yourself. I am an urn, not an adviser. Though my advice is excellent.' },
      // team — сторона в матче (player_team). В игре команда 1 — The Hidden King (Amber), команда 2 — The Archmother (Sapphire);
      // в данных матча они идут с нуля: 0 и 1. Перед стартом сверить на одном живом матче.
      options: [
        { key: 'king', team: 0, art: 'side-king', title: { ru: 'Скрытый Король', en: 'The Hidden King' }, why: { ru: 'Двор и Даунтаун. Победи любым героем за сторону Скрытого Короля.', en: 'The Court and Downtown. Win with any hero on the Hidden King’s side.' } },
        { key: 'mother', team: 1, art: 'side-mother', title: { ru: 'Праматерь', en: 'The Archmother' }, why: { ru: 'Направляющая Рука и Аптаун. Победи любым героем за сторону Праматери.', en: 'The Guiding Hand and Uptown. Win with any hero on the Archmother’s side.' } },
      ],
      outro: {
        ru: 'Earnest наконец заполняет отчёт для Ковена: «Причина: Макласки. Повторяю: Макласки». Дух клерка свободен. «До Маэлстрёма осталось недолго. Увидимся у Ритуала, бегун».',
        en: 'Earnest finally fills in the report for the Coven: “Cause: McLusky. I repeat: McLusky.” The clerk’s spirit is free. “The Maelstrom is not far off. See you at the Ritual, runner.”',
      },
    },
  ],

  epilogue: {
    king: {
      art: 'comic-epilogue-king', who: { ru: 'Скрытый Король', en: 'The Hidden King' },
      text: {
        ru: 'Трещина не закрывается: она темнеет и уходит в тень города. Роднички иссякают. Где-то наверху, в заколоченной квартире Hell’s Kitchen, гаснет свет. «Он запомнит, кто ему помог», — говорит Earnest и долго молчит.',
        en: 'The crack does not close: it darkens and slips into the city’s shadow. The springs run dry. Somewhere above, in a boarded-up Hell’s Kitchen flat, a light goes out. “He will remember who helped him,” says Earnest, and is silent for a long time.',
      },
    },
    mother: {
      art: 'comic-epilogue-mother', who: { ru: 'Праматерь', en: 'The Archmother' },
      text: {
        ru: 'Трещина зарастает синим кристаллом, ровным, как гранит Аптауна. Роднички застывают на улицах стеклянными каплями. «Порядок. Ей понравится», — с облегчением говорит Earnest.',
        en: 'The crack heals over with blue crystal, as even as Uptown granite. The springs freeze in the streets as drops of glass. “Order. She will like that,” says Earnest with relief.',
      },
    },
  },

  // Трек «Дары»: награды за роднички, только косметика на сайте. Что рисовать — docs/art/UNDER_THE_APPLE_ART.md
  track: [
    { id: 'title-runner', at: 100, kind: 'title', name: { ru: 'Титул «Бегун Ковена»', en: 'Title: Coven Runner' }, title: { ru: 'Бегун Ковена', en: 'Coven Runner' } },
    { id: 'frame-brass', at: 250, kind: 'frame', name: { ru: 'Латунная рамка карточки лутбокса', en: 'Brass loot-box card frame' } },
    { id: 'badge-spring', at: 450, kind: 'badge', name: { ru: 'Значок «Родничок»', en: 'Spring badge' } },
    { id: 'plate-sewer', at: 650, kind: 'plate', name: { ru: 'Табло автомата «Люк»', en: 'Manhole slot-machine plate' } },
    { id: 'frame-spring', at: 900, kind: 'frame', name: { ru: 'Светящаяся рамка карточки', en: 'Glowing card frame' } },
    { id: 'egg-earnest', at: 1150, kind: 'egg', name: { ru: 'Earnest в пасхалке автомата', en: 'Earnest in the slot-machine easter egg' } },
    { id: 'title-mclusky', at: 1400, kind: 'title', name: { ru: 'Титул «Друг Макласки»', en: 'Title: Friend of McLusky' }, title: { ru: 'Друг Макласки', en: 'Friend of McLusky' } },
  ],
};
