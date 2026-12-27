'use strict';
// Варианты экрана: каждый — набор настроек, любой можно менять на сайте.
{
const base = { art: 'paint', view: 'side', size: .82, cell: 4, shape: 'square', tone: 'four', pal: 'vfd3', ghost: .5, glow: .6, bloom: .45, mesh: 'none', scan: 0, persist: 0, jitter: .3, bright: 1, vig: .15,
  biome: 'mount', time: 'night', wx: 'clear', bounce: 1, calm: 'live', flash: true, driver: true, dog: false, wood: false,
  fcell: 4, fstyle: 'dots', bar: 'glass', eq: 'side', rev: false };
const v = (id, name, o) => ({ id, name, S: { ...base, ...o } });
window.VFD.BASE = base;
// порядок выбрал владелец 26 декабря 2026
window.VFD.VARIANTS = [
  v('dune', 'Пустынный закат', { cell: 2, pal: 'sunset', biome: 'desert', time: 'dusk', wx: 'cloud', size: .78, fcell: 2, fstyle: 'seg', ghost: .25, bloom: .55, bar: 'fade' }),
  v('game', 'Игра на лампе', { art: 'seg', cell: 3, pal: 'game', size: .8, ghost: .6, fcell: 3, fstyle: 'seg', time: 'day', glow: .45, bloom: .3, mesh: 'grid' }),
  v('neon', 'Ночной город', { cell: 3, pal: 'blue', biome: 'city', wx: 'rain', size: .8, fcell: 3, eq: 'wide', ghost: .35, bloom: .6 }),
  v('grid', 'Неоновая сетка', { art: 'wire', view: 'rear', cell: 1, pal: 'phos', tone: 'smooth', biome: 'mount', time: 'dusk', size: 1, ghost: 0, glow: .6, bloom: .35, persist: .3, scan: .3, fcell: 2, jitter: 0 }),
  v('trail', 'Тропа', {}),
  v('chase', 'Погоня', { art: 'shade', view: 'rear', cell: 2, pal: 'sunset', biome: 'coast', time: 'dusk', size: .92, rev: true, fcell: 2, ghost: .15, bloom: .6 }),
  v('lidar', 'Лидар', { art: 'points', view: 'orbit', cell: 2, pal: 'phos', tone: 'smooth', persist: .5, size: 1.1, ghost: 0, glow: 1.4, bloom: .6, biome: 'mount', fcell: 2, eq: 'wide', jitter: 0, bar: 'fade' }),
  v('movie', 'Кино', { art: 'shade', view: 'orbit', cell: 3, pal: 'vfd3', size: .96, ghost: .35, fcell: 3, eq: 'wide', time: 'day', wx: 'cloud', bar: 'fade' }),
  v('map', 'Карта высот', { art: 'map', view: 'top', cell: 2, pal: 'emerald', size: .8, ghost: .15, fcell: 2, fstyle: 'seg', bloom: .4 }),
  v('chunk', 'Крупная точка', { cell: 7, shape: 'round', pal: 'amber', biome: 'fields', size: .95, ghost: .7, glow: .9, bloom: .7, fcell: 4, time: 'day', driver: false }),
  v('scope', 'Осциллограф', { art: 'wire', view: 'orbit', cell: 1, pal: 'crt', tone: 'smooth', persist: .9, size: .86, ghost: 0, glow: .9, bloom: .3, fcell: 2, biome: 'none', jitter: 0, bar: 'fade' }),
  v('face', 'Лицом к лицу', { art: 'shade', view: 'front', cell: 3, shape: 'round', pal: 'vfd3', biome: 'forest', size: 1, ghost: .45, glow: .8 }),
  v('cube', 'Макет', { art: 'shade', view: 'iso', cell: 2, pal: 'white', biome: 'forest', wx: 'snow', size: .95, ghost: .12, fcell: 3, fstyle: 'seg' }),
  v('pocket', 'Карманная ЖК', { cell: 3, pal: 'lcd', tone: 'four', biome: 'fields', time: 'day', wx: 'cloud', ghost: .7, fcell: 3, fstyle: 'seg', vig: .2, jitter: 0 }),
  v('quiet', 'Тишина', { cell: 2, pal: 'vfd', biome: 'none', size: .95, tone: 'smooth', ghost: .1, fcell: 4, calm: 'calm', bloom: .7, driver: false, bar: 'fade' }),
  v('moon', 'Луна', { art: 'shade', view: 'r34', cell: 3, tone: 'bit', pal: 'white', biome: 'moon', size: .96, ghost: .25, fcell: 3, bar: 'light', glow: .5 }),
];

const P = window.VFD, names = o => Object.entries(o).map(([k, q]) => [k, q.name]);
// main — пять главных, видны сразу и по порядку; остальные открывает «Все настройки».
// Когда настройка ни на что не влияет, её не показываем, а главная гаснет. c: S — настройки, hot — экран HOTHMI, lcd — палитра ЖК.
const big = c => !c.hot, lamp = c => !c.hot && !c.lcd, segs = c => c.S.art === 'seg' && P.flat(c.S), dots = c => !c.hot && !segs(c), drawn = c => c.S.art === 'paint' && P.flat(c.S);
P.SETS = [
  { name: 'Вид', items: [
    { k: 'pal', main: 1, name: 'Цвет', t: 'pal' },
    { k: 'art', main: 2, name: 'Стиль', t: 'opts', o: [['paint', 'Рисунок'], ['shade', 'Объём'], ['wire', 'Каркас'], ['points', 'Точки'], ['seg', 'Сегменты'], ['map', 'Карта']] },
    { k: 'view', name: 'Обзор', t: 'opts', o: names(P.VIEWS) },
    { k: 'size', name: 'Размер', t: 'range', min: .4, max: 1.1 } ] },
  { name: 'Поведение', items: [
    { k: 'calm', name: 'На ходу', t: 'opts', o: [['live', 'Живая'], ['calm', 'Спокойнее'], ['still', 'Замирает']] },
    { k: 'bounce', name: 'Прыгучесть', t: 'range', min: 0, max: 2, when: c => c.S.calm !== 'still' },
    { t: 'flags', o: [['driver', 'Водитель', drawn], ['dog', 'Пёс в окне', drawn], ['wood', 'Дерево на бортах', c => drawn(c) || !P.flat(c.S) && !/wire|points|map/.test(c.S.art) && !/front|rear/.test(c.S.view)], ['flash', 'Молнии, только стоя', c => c.S.wx === 'storm']] } ] },
  { name: 'Точки', items: [
    { k: 'cell', main: 4, name: 'Точка', t: 'step', o: [1, 2, 3, 4, 5, 7, 9], when: dots },
    { k: 'shape', name: 'Форма', t: 'opts', o: [['square', 'Квадрат'], ['round', 'Круг', c => Math.max(segs(c) ? 1 : c.S.cell, c.S.fcell) > 2], ['full', 'Без зазора']], when: big },
    { k: 'tone', name: 'Полутона', t: 'opts', o: [['bit', 'Горит или нет'], ['four', '4 ступени'], ['smooth', 'Плавно', big]], when: c => !segs(c) },
    { k: 'mesh', name: 'Сетка', t: 'opts', o: [['none', 'Нет'], ['grid', 'Решётка'], ['honey', 'Соты'], ['diag', 'Косая']], when: lamp } ] },
  { name: 'Свет', items: [
    { k: 'bright', name: 'Яркость', t: 'range', min: .15, max: 1, when: big }, { k: 'glow', main: 5, name: 'Свечение', t: 'range', min: 0, max: 1.5, when: lamp }, { k: 'bloom', name: 'Ореол', t: 'range', min: 0, max: 1.5, when: lamp }, { k: 'ghost', name: 'Погашенные', t: 'range', min: 0, max: 1, when: lamp },
    { k: 'persist', name: 'Послесвечение', t: 'range', min: 0, max: .97 }, { k: 'scan', name: 'Строки', t: 'range', min: 0, max: 1, when: big }, { k: 'jitter', name: 'Неровность', t: 'range', min: 0, max: 1, when: big } ] },
  { name: 'Шапка и подвал', items: [
    { k: 'fstyle', name: 'Цифры', t: 'opts', o: [['dots', 'Точки'], ['seg', 'Сегменты']], when: c => big(c) && c.S.fcell < 4 },
    { k: 'fcell', name: 'Точка надписей', t: 'opts', o: [[2, 'Мелкая'], [3, 'Средняя'], [4, 'Крупная']], when: big },
    { k: 'bar', name: 'Подложка', t: 'opts', o: [['glass', 'Стекло'], ['fade', 'Дымка'], ['light', 'Светлая']], when: big },
    { k: 'eq', main: 6, name: 'Эквалайзер', t: 'opts', o: [['side', 'Сбоку'], ['wide', 'Во всю ширину']] },
    { t: 'flags', o: [['rev', 'Полоска оборотов сверху']] } ] },
];

// сцена — только место, время, погода и дорога; что делает машина, решает ряд состояний. pace — во сколько раз быстрее обычного едут здесь
// ic — значок 9×9 точек, рисуем сами: символы шрифта iPhone может заменить на цветные эмодзи
P.SCENES = [
  { id: 'own', ic: '....#..../....#..../...###.../..#####../#########/..#####../...###.../....#..../....#....', name: 'Как задумано', tip: 'У каждого варианта своё место' },
  { id: 'city', ic: '...###.../...#.#.../...###.../####.####/#.####.#./####.####/#.####.#./####.####/#########', name: 'Город', tip: 'Ночь, дождь, асфальт', road: 'asphalt', pace: .75, over: { biome: 'city', time: 'night', wx: 'rain' } },
  { id: 'sea', ic: '........./.##...##./#..#.#..#/....#..../........./.##...##./#..#.#..#/....#..../.........', name: 'Море', tip: 'Закат, трасса вдоль берега', road: 'asphalt', pace: 1.45, over: { biome: 'coast', time: 'dusk', wx: 'clear' } },
  { id: 'dirt', ic: '....#..../...#.#.../...#.#.../..#...#../..#.#.#../.#..#..#./.#.....#./#...#...#/#...#...#', name: 'Просёлок', tip: 'День, поля, грунт', road: 'gravel', over: { biome: 'fields', time: 'day', wx: 'cloud' } },
  { id: 'rocks', ic: '........./...#...../..###..../..###.#../.#######./.########/#########/#########/.........', name: 'Горы', tip: 'День, камни', road: 'rocks', over: { biome: 'mount', time: 'day', wx: 'clear' } },
  { id: 'sand', ic: '...##..../...##..#./#..##..#./#..##..#./#..#####./#####..../...##..../...##..../...##....', name: 'Пустыня', tip: 'Закат, грунт', road: 'gravel', pace: 1.3, over: { biome: 'desert', time: 'dusk', wx: 'clear' } },
  { id: 'storm', ic: '.....##../....##.../...##..../..######./.....##../....##.../...##..../..##...../..#......', name: 'Гроза', tip: 'Ночь, лес, молнии', road: 'gravel', over: { biome: 'forest', time: 'night', wx: 'storm' } },
  { id: 'frost', ic: '....#..../.#..#..#./..#.#.#../...###.../#########/...###.../..#.#.#../.#..#..#./....#....', name: 'Зима', tip: 'Сумерки, лес, снег, 14 градусов мороза', road: 'gravel', temp: -14, over: { biome: 'forest', time: 'dusk', wx: 'snow' } },
  { id: 'moon', ic: '...###.../..###..../.###...../.###...../.###...../.####...#/..#######/...#####./.........', name: 'Луна', tip: 'Почему бы и нет', road: 'rocks', over: { biome: 'moon', time: 'night', wx: 'clear' } },
];
}
