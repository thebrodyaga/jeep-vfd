# Jeep VFD

Часы и экран в стиле VFD для Jeep Wagoneer Limited XJ 1988 года. Встают на место штатных часов, справа от спидометра. Родное светящееся стекло часов остаётся, под ним появляется экран 4″: машина, скорость, музыка. Каким он будет, ещё выбирается.

### [Открыть сайт проекта](https://thebrodyaga.github.io/jeep-vfd/)

[<img src="docs/img/site-screen.jpg" alt="Варианты экрана в корпусе часов">](https://thebrodyaga.github.io/jeep-vfd/screen/)

[Варианты экрана](https://thebrodyaga.github.io/jeep-vfd/screen/), на сайте они живые: можно сменить место, погоду и что делает машина.

| [Корпус в 3D](https://thebrodyaga.github.io/jeep-vfd/) | [Плата и схема](https://thebrodyaga.github.io/jeep-vfd/board/) |
|---|---|
| [<img src="docs/img/site-case.jpg" height="420" alt="Корпус в разборе">](https://thebrodyaga.github.io/jeep-vfd/) | [<img src="docs/img/site-board.jpg" height="420" alt="Плата, вид сзади">](https://thebrodyaga.github.io/jeep-vfd/board/) |

## Как устроено

- **Часы:** родное стекло Futaba, время приходит с iPhone по Bluetooth.
- **Экран:** Newhaven 4″, 480 × 480.
- **Два контроллера:** ESP32-S3 ведёт часы и связь, ESP32-P4 рисует картинку.
- **Плата:** одна, 70 × 106.5 мм, четыре слоя. Питание от зажигания, на стоянке ток не берёт.
- **Корпус:** три печатные детали по размерам родного. Штатную рамку и проводку резать не нужно.

## Что готово

Схема, плата и корпус нарисованы, считал и рисовал их ИИ (Claude). Вживую ещё ничего не собрано, прошивки нет. Подробно — в [состоянии проекта](docs/status.md).

## Что было

| Место в машине | Штатные часы | Их стекло |
|---|---|---|
| <img src="docs/img/niche-1988-front.jpg" height="260" alt="Ниша часов, рамка приборов снята"> | <img src="docs/img/clock-1988-front.jpg" height="260" alt="Штатные часы 1988 года"> | <img src="docs/img/clock-1988-vfd-front.jpg" width="330" alt="Стекло VFD на старой плате"> |

## Что где лежит

- [hardware/](hardware/README.md) — схема и плата в KiCad, файлы для завода
- [enclosure/](enclosure/README.md) — корпус, STL и STEP
- [design/screen/](design/screen/) — демо экрана
- [docs/](docs/) — [часы](docs/clock.md), [экран](docs/display.md), [детали](docs/parts.md), [место в машине](docs/panel.md), [контроллеры и прошивка](docs/architecture.md)
- [site/](site/) — сайт, собирается командой `python3 site/build.py`

Контур корпуса — по [модели MJjeep](https://www.thingiverse.com/thing:4189318), CC BY-NC: детали корпуса продавать нельзя.
