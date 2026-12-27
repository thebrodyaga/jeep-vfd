# Схема и плата

**Читать: [вся схема одной картинкой](../docs/img/schematic.svg).** По листам — [schematic.pdf](schematic.pdf) или картинки: [обзор](pages/1-overview.png), [питание](pages/2-power.png), [S3](pages/3-s3.png), [P4](pages/4-p4.png), [экран](pages/5-screen.png), [часы](pages/6-clock.png), [защита питания VFD](pages/7-vfd-supply.png). Плата: [что где стоит](pages/9-main-plan.svg), [сзади](pages/10-main-back.png), [со стороны дисплея](pages/11-main-display.png). Детали — в [docs/parts.md](../docs/parts.md).

- `main/jeep-main.kicad_pro` — весь проект, одна плата. Открывать в KiCad 10.
- Схему рисует скрипт. **Правки вносить в [tools/build.py](tools/build.py)**, иначе следующий запуск их сотрёт. Файл платы (`.kicad_pcb`) он не трогает.
- Плату рисует [tools/pcb_main.py](tools/pcb_main.py), сам прогоняет проверку KiCad. **Он тоже перезаписывает файл:** правки мышью пропадут. После правки схемы запускать и его. Два правила для 12 В он пишет в `main/jeep-main.kicad_dru`, KiCad проверяет и их: не меньше 0.4 мм до ножек S3 и между площадками 12 В и площадками соседних деталей. Дорожкам под маской хватает общих 0.2.
- **Плата с 2026-12-27 нарисована под экран на 4 мм выше,** S3 тоже выше: [корпус в enclosure/ под неё подходит](../docs/display.md#новая-плата). Если двигать дальше: J3 считается от `LCD`, детали под S3 от `S3Y`, преобразователь 12 → 5 В от `AX`, детали рядом с P4 и пары DSI от `P4Y`, вырез под шлейф — `NOTCH`.
- Дорожки ищет [tools/route.c](tools/route.c), скрипт собирает его сам (нужен `clang` из Xcode). [tools/plan_main.py](tools/plan_main.py) рисует подписанную картинку, запускать после `pcb_main.py`.
- Свои посадочные места лежат в `lib/jeep.pretty`, их создаёт скрипт платы.
- [tools/bom.py](tools/bom.py) выгружает из схемы [BOM для JLCPCB](../docs/parts.md#bom-для-jlcpcb) в `bom/`. Номера деталей — в [tools/jlc.py](tools/jlc.py), руками CSV не править.
- [tools/fab.py](tools/fab.py) делает файлы для завода в `fab/`: Gerber со сверловкой и места деталей. Запускать последним, он сам сверяет их с платой.
- [tools/check.py](tools/check.py) сверяет соединения с таблицей, выписанной отдельно из даташитов.

```bash
python3 hardware/tools/build.py && python3 hardware/tools/check.py && python3 docs/img/schematic.py && python3 hardware/tools/bom.py
```

```bash
/Applications/KiCad/KiCad.app/Contents/Frameworks/Python.framework/Versions/Current/bin/python3 hardware/tools/pcb_main.py && python3 hardware/tools/plan_main.py
```

```bash
python3 hardware/tools/fab.py
```

Посмотреть плату и схему в браузере: `python3 site/build.py`, потом открыть `site/build/board/index.html`. KiCad для этого не нужен, сборка читает `main/jeep-main.kicad_pcb`, BOM и `docs/img/schematic.svg`. Что делает каждая деталь, записано в [site/board/parts.json](../site/board/parts.json) на трёх языках: если детали на плате изменились, поправить и его, иначе сборка остановится.

Общую картинку рисует [docs/img/schematic.py](../docs/img/schematic.py). Соединения он сверяет сам, номиналы надо менять в обоих местах.

[Что ещё уточнить до заказа](../docs/parts.md#чего-не-хватает-для-платы).
