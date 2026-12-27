# Дизайн: VFD-вид на обычном экране и ретро-сцены

Собрано 2026-12-18. Здесь не железо, а **как это выглядит**: как рисуют VFD на LCD/OLED (подход Phosphor), как выглядели настоящие VFD эпохи и какие ретро-анимации делают на микроконтроллерах. Описания — по страницам проектов и магазинов, сами вещи не запускали.

Лучший найденный образец VFD-вида на экране по-прежнему [Phosphor](phosphor.md). Ниже — что добавить к его приёмам.

## Приёмы VFD-вида

| Приём | Как выглядит | Где видно |
|---|---|---|
| **Призраки** | все сегменты и точки всегда слабо светятся, горящие — поверх | Phosphor (GHOST); Garmin [Retro Digital](https://apps.garmin.com/en-US/apps/849eee57-9e19-450e-b7c4-50bf4c563b70) («all segments faintly lit»); готовый слой «Retro unpowered grid» в [EleksTube-IPS-Retro-Nixie-Digits](https://github.com/neptune2/EleksTube-IPS-Retro-Nixie-Digits) (MIT) |
| **Ореол** | тусклые пиксели вокруг ярких, без размытия | Phosphor (HALO, 1 px); [Oscilloscope Clock Simulation](https://hackaday.io/project/205049-oscilloscope-clock-simulation-on-a-round-display) на ESP32-S3 — то же для линий |
| **Сетка поверх знаков** | мелкая решётка или соты поверх горящего — как управляющая сетка настоящей лампы | Retro Digital («fine control grille»); [Fluoro VFD Data Face](https://apps.garmin.com/en-US/apps/9c1ec0b0-7923-4110-aa7c-233a67288c65) (точечная сетка); [Astra Triode](https://apps.garmin.com/apps/4f7948e5-b09a-4fca-b63f-cc884a247850) (соты, нити накала, геттер). **У Phosphor этого нет** |
| **Наклонные сегменты** | 7-сегментные цифры с наклоном, как в магнитолах и приборах 80-х | Fluoro VFD Data Face |
| **Аннунциаторы** | фиксированные надписи и значки, которые только горят или гаснут: AM/PM, будильник, Bluetooth; строка дней недели с горящим сегодняшним | Fluoro VFD Data Face, [Fluoro VFD](https://apps.garmin.com/en-US/apps/3b4370e1-04f0-43ce-803b-1c8c4205858c) («like an old hi-fi or a car dashboard clock») |
| **Сегментные шкалы** | столбик из N сегментов вместо стрелки | Fluoro Data Face (20 шагов); бар-графы C4 Corvette; [VFD-полосы на HTML/CSS](https://hackaday.io/project/192860-primary-buffer-panel-v2/log/240340-vfd-segment-displays-in-htmlcss-for-my-simpit) с порогами цвета |
| **Живая неравномерность** | лёгкий случайный сдвиг оттенка, фальшивые строки развёртки, «выгорание» | HTML/CSS-полосы (5 % шанс сдвига оттенка, scanlines); идея поддельного выгорания из [Nearly NIMO](https://hackaday.com/2018/09/16/this-nearly-nimo-clock-fakes-it-and-makes-it) |
| **Цвет через светофильтр** | основа сине-зелёная (родной цвет люминофора), белый — через розовый фильтр, янтарь и красный — через свои | [Hackaday, 2023](https://hackaday.com/2023/02/26/a-loving-look-inside-vacuum-fluorescent-displays); Fluoro VFD — 9 цветов от мятного до янтарного и красного |
| **Включение** | экран «просыпается»: накал, вспышка, тест всех сегментов | Astra Triode (включение при подъёме руки); C4 Corvette при зажигании ([The Drive](https://www.thedrive.com/news/c4-corvette-start-up-sequence-proves-digital-dashes-used-to-be-sick)); Phosphor (схлопывание, как у кинескопа) |
| **Морфинг** | цифры и надписи перетекают точками из одной в другую | [Bringing Text to Life on an ESP32](https://hackaday.io/project/206968-bringing-text-to-life-on-an-esp32), библиотека [DGX](https://github.com/jef-sure/esp32-component-dgx) |

**Шрифты со свободной лицензией:** [DSEG](https://github.com/keshikan/DSEG) — 7- и 14-сегментные (SIL OFL); VT323 — пиксельный (на нём [VFD-циферблат для Wear OS](https://mrcsabatoth.gitlab.io/blog/wearos-watch-faces.html), [код](https://github.com/CsabaConsulting/VFDWatchFace)). Свой 5×7, как у Phosphor, тоже вариант.

## Как это выглядело в 80-х

**Приборы машин.**
- [Core77: дикие цифровые приборы 80-х](https://core77.com/posts/109822/A-Look-at-Some-Wild-1980s-Digital-Dashboards) — галерея: Citroën BX Digit, Cadillac Eldorado 1987 и Allanté, Toyota Soarer 1986, Subaru Alcyone/XT, Toyota Cressida, KITT. Вывод самой статьи: эти приборы старались ослепить, а не быть удобными. Нам — наоборот, сначала читаемость.
- **Corvette C4 (1984):** бар-графы скорости и оборотов, шрифт в духе Eurostile, подписи словами, а не значками. При зажигании панель эффектно оживает.
- **Nissan 300ZX Z31:** большие зелёные VFD, предупреждения красным и оранжевым.
- Ещё списки (сами страницы не открылись, нашлись поиском): [Hagerty, 12 retro digital dashboards](https://www.hagerty.co.uk/articles/lists/12-favourite-retro-digital-dashboards-volume-one/), [SlashGear](https://www.slashgear.com/1958573/classic-cars-with-digital-dashboards-before-popular).

**Магнитолы.**
- [Pioneer DEH-P6400](https://theautopian.com/remember-the-time-pioneer-would-let-you-put-dolphins-in-your-dashboard) (2002, OEL, не VFD, но тот же дух): дельфины, индикаторы уровня, трубы, гоночные сцены с разрезом мотора.
- Kenwood: демо-режим перебирает 7 видов спектроанализатора.
- Идея для нас: библиотека коротких сцен, которые идут по кругу, пока машина стоит.

**Настольные игры на VFD** (Bandai FL, Coleco Pac-Man, Epoch Astro Wars, Tomy Tron):
- Готовые фигурки-сегменты из цветного люминофора поверх напечатанного фона — анимация «перескоками» между фиксированными положениями.
- Это самый родной для VFD вид сцен. Phosphor делает так свою игру Lighthouse Keeper (в стиле Game & Watch).
- Посмотреть вживую можно в [Handheld History Collection](https://blog.archive.org/2018/03/18/some-very-entertaining-plastic-emulated-at-the-archive/) Internet Archive (эмуляция в браузере); [список VFD-игр](https://segaretro.org/Category:VFD_games).

## Ретро-сцены и анимации на микроконтроллерах

| Проект | Что показывает | Чем полезен | Код |
|---|---|---|---|
| [Phosphor](https://github.com/melihkoray/phosphor) | аквариум, камин с котом, маяк, лайнер, снег, лава-лампа, песочные часы | лучший уровень: сцены идут по времени суток, тема перекрашивает их под «машину» | GPL-3.0 |
| [CYD Aquarium](https://github.com/Lagerpun/esp32-cyd-aquarium) | пиксельный аквариум 80×106, нарисованный точками, как LED-матрица; рыбы, черепахи, осьминоги сами живут | сцена точками на сетке — близко к VFD; часы поверх сцены; подсветка по датчику света | AGPL-3.0 |
| [Clockwise](https://github.com/jnthas/clockwise) и [Clock Club](https://github.com/jnthas/clock-club) | пиксельные циферблаты 64×64 (Mario, Pac-Man, Castlevania, карта мира) | **темы как JSON-данные**, а не код; плавная автояркость | MIT |
| [Tronbyt / Tidbyt apps](https://github.com/tronbyt/apps) | сотни мини-приложений 64×32 | Pixlet рендерит в GIF/WebP и показывает в браузере — удобно для превью сцен | Apache-2.0 |
| [Demofruit](https://learn.adafruit.com/demo-jam-fruit-scene) (Adafruit, RP2350) | демосцена: звёздное поле, плазма с циклом палитры, ротозум, каркасная долина, «Жонглёр» с Amiga | классические эффекты, которые укладываются в микроконтроллер; цикл палитры почти бесплатен | — |
| [Гаджет theor](https://www.hackster.io/news/theor-s-esp32-gadget-is-a-love-note-to-feature-creep-and-demoscene-technology-f6b84f71ddbe) | ESP32, OLED 128×128, 16-цветные палитры | анимации по таймлайну из демосценового трекера GNU Rocket | — |
| [Flying Toasters](https://learn.adafruit.com/circuitpython-sprite-animation-pendant-mario-clouds-flying-toasters) (Adafruit) | летающие тостеры и облака на TFT 240×240 | спрайт-лист и случайное появление спрайтов — проще некуда | код в репозитории Adafruit |
| [LCD-Game-Shrinker](https://github.com/bzhxx/LCD-Game-Shrinker) | сжимает графику Game & Watch для микроконтроллера | как хранить фиксированные сегменты-фигурки компактно, с тенью | GPL-3.0 |

Чужих персонажей (Mario, Pac-Man, тостеры After Dark) не берём — только как пример техники. Сцены рисуем свои.

## Ретро-приборы в машинах

| Проект | Что это |
|---|---|
| [Nissan 300ZX, «vaporwave»-приборы](https://www.thedrive.com/news/how-this-crafty-diyer-created-a-sweet-vaporwave-gauge-cluster-with-custom-coding) | перепрограммированная цифровая панель Ford (LCD) с накладкой в стиле 80-х; самодельные платы переводят аналоговые датчики в CAN. Пример: как стилизация делает «родной» вид |
| [Miata Sci-Fi Digital Dash](https://hackaday.com/2021/06/27/miata-sci-fi-digital-dash/) | панель в стиле Star Trek: два Arduino Due, TFT 7". Урок из статьи: слабое питание давало просадки и сбои |
| [Volvo PV544 на никси](https://hackaday.com/2025/12/24/nixie-tube-dashboard-is-period-appropriate-hack-to-vintage-volvo) | щиток на газоразрядных лампах; «period-appropriate» — та же идея, что у нас |
| [MPGuino с ретро-видом](https://spectrum.ieee.org/mpguino) | бортовой компьютер расхода на Arduino со стрелкой VDO |

## Что из этого взять в наш дисплей

1. **База — приёмы Phosphor:** призраки, ореол, точечный шрифт, скошенные сегменты, палитра по ролям.
2. **Добавить сетку-решётку поверх горящего.** Это сильнее всего «продаёт» настоящий VFD, и у Phosphor её нет.
3. **Аннунциаторы и сегментные шкалы** вместо свободной графики: подписи словами, как у C4, шкала температуры или напряжения из сегментов.
4. **Включение по зажиганию:** сначала тусклая сетка-призрак, потом тест всех сегментов, потом рабочий экран — пара секунд, как у приборов 80-х.
5. **Цвет:** основной сине-зелёный; запасной вариант «через фильтр» (янтарь) — решать владельцу.
6. **Сцены — только на стоянке**, как демо-режим магнитолы. На ходу — спокойный экран без анимации (правило безопасности из CLAUDE.md).
7. **Сцены в духе VFD-игр:** фиксированные фигурки-сегменты с призраками, движение перескоками. Это родней для VFD, чем полноцветный пиксель-арт. Сюжеты свои: дорога, горы, ночь, Jeep.
8. **Превью в браузере до железа,** как `mockups.html` у Phosphor или Pixlet у Tidbyt. Сделано: [design/mockup.html](../design/mockup.html).
