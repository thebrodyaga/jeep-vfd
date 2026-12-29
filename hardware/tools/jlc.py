"""Какую деталь JLCPCB ставить на какое место. Единственное место для номеров C…: отсюда их берут build.py (поле LCSC в схеме) и bom.py (BOM).
Строка: обозначения | номер JLCPCB | модель | изготовитель | тип | цена за 1 шт., $ | на складе | заметка. Смотрел 2026-12-24."""
DATE = '2026-12-24–26'
T = """
C1 C2 | C2992598 | FZ100UF50V90RV0066 | KNSCHA | Extended | 0.1023 | 9463 | 105 °C, 3000 ч
C3 | C49451356 | TCC1210X7R475K101MT | CCTC | Extended | 0.1488 | 29484 |
C4 C101 C102 C103 C104 | C106243 | CC0805KKX7R0BB104 | YAGEO | Extended | 0.0133 | 1511278 |
C5 C9 C11 C15 C16 C20 C22 | C14663 | CC0603KRX7R9BB104 | YAGEO | Basic | 0.0044 | 34921100 |
C6 C7 C8 C12 C13 C14 C18 C19 | C87996 | CL31B226KPHNNNE | Samsung | Extended | 0.0662 | 196049 | 10 В. 2026-12-29 вместо Samwha CS3216X7R226K160NRI: у той в даташите X5R
C10 C23 | C70462 | CC1206KKX7R8BB106 | YAGEO | Extended | 0.1710 | 128492 | C23 по схеме 16 В, ставим ту же 25 В
C17 C21 C105 | C559769 | CC0603KRX7R9BB105 | YAGEO | Extended | 0.0378 | 309055 | 50 В, по схеме хватает 25 В
C30 | C14858 | CL10C101JB8NNNC | Samsung | Basic | 0.0049 | 4942226 |
C24 | C133050 | CC1206KKX7R9BB225 | YAGEO | Extended | 0.0948 | 15582 |
D1 | C1973218 | SM8S24AHE3_A/I | Vishay | Extended | 3.0764 | 41 | вместо AHM3, его нет на складе; подошва — анод
D2 | C717458 | SS510 | LGE | Extended | 0.1166 | 3984 | корпус SMC, под тем же именем бывает SMA
D3 D101 D102 | C95872 | M7 | MDD | Basic | 0.0100 | 4803144 |
D7 | C2481 | SS16 | MDD | Extended | 0.0219 | 285832 |
D5 D6 | C40919 | BAV199,215 | Nexperia | Extended | 0.0352 | 30902 |
J3 | C506794 | FH12A-24S-0.5SH(55) | Hirose | Extended | 0.8953 | 2067 | контакты сверху
L1 | C19191628 | XAL6060-153MEC | Coilcraft | Extended | 7.1123 | 495 | вместо SRP6060FA-150M: 2026-12-28 на складе остался 1. Номиналы те же, площадки почти те же
L2 | C83465 | SWPA8040S6R8MT | Sunlord | Extended | 0.1342 | 701 | 3.6 А, насыщение 4.55 А
L3 | C48427 | SWPA4020S4R7MT | Sunlord | Extended | 0.0577 | 33424 |
R1 | C190228 | 25121WF360JT4E | UNI-ROYAL | Extended | 0.0355 | 5700 |
R3 R28 | C14891 | 0603WAF6492T5E | UNI-ROYAL | Extended | 0.0021 | 138429 |
R4 | C25803 | 0603WAF1003T5E | UNI-ROYAL | Basic | 0.0020 | 16776421 |
R5 | C25962 | 0603WAF2492T5E | UNI-ROYAL | Extended | 0.0015 | 510645 |
R6 R7 R8 R9 | C22775 | 0603WAF1000T5E | UNI-ROYAL | Basic | 0.01 | 11677146 |
R10 R13 | C149504 | 0805W8F1003T5E | UNI-ROYAL | Basic | 0.0034 | 3505868 |
R11 R14 | C31850 | 0603WAF2202T5E | UNI-ROYAL | Basic | 0.0020 | 2166184 |
R12 R15 R16 R18 R20 R21 | C21190 | 0603WAF1001T5E | UNI-ROYAL | Basic | 0.0015 | 30848665 |
R17 R19 R22 R102 | C25804 | 0603WAF1002T5E | UNI-ROYAL | Basic | 0.0017 | 44129496 |
R23 | C68930 | 0805W8F147KT5E | UNI-ROYAL | Extended | 0.0039 | 1804 |
R31 | C22935 | 0603WAF1004T5E | UNI-ROYAL | Basic | 0.0016 | 5325971 |
R27 | C25811 | 0603WAF2003T5E | UNI-ROYAL | Basic | 0.0015 | 1821835 |
R101 | C18002 | 1206W4F2000T5E | UNI-ROYAL | Extended | 0.0047 | 96027 |
U5 | C1848341 | TPS26621DRCR | TI | Extended | 1.3386 | 2885 | DRC0010J, вывод 1 сверху слева в EasyEDA
F2 | C315900 | 1812L020/60DR | Littelfuse | Extended | 0.3764 | 457 | PPTC, 60 В
R29 R30 | C305271 | WF25P4R70FTL | Walsin | Extended | 0.1197 | 2456 | 2 Вт при условиях производителя
R32 | C705723 | RT0603BRD0712K1L | Yageo | Extended | 0.0308 | 6809 | 0.1 %, 25 ppm
R33 | C110776 | RT0603BRD071KL | Yageo | Extended | 0.0280 | 892649 | 0.1 %, 25 ppm
R34 | C861410 | RT0603BRD0744K2L | Yageo | Extended | 0.0288 | 1388 | 0.1 %, 25 ppm
C31 | C338088 | CGA6M3X7S2A475KT0Y3S | TDK | Extended | 0.6209 | 575 | 4.7 мкФ 100 В X7S
C32 | C309062 | CL32B226KAJNNNE | Samsung | Extended | 0.1577 | 129782 | 22 мкФ 25 В X7R
C33 | C13967 | CL21B474KBFNNNE | Samsung | Basic | 0.0169 | 443246 | 470 нФ 50 В X7R
U1 | C3192337 | LMR38020SDDAR | TI | Extended | 2.0998 | 8586 |
U2 | C2071868 | AP63200WU-7 | Diodes | Extended | 0.9753 | 7879 |
U3 | C56406906 | ESP32-P4-Core-32MB | Waveshare | Extended | 0 | 0 | свой: куплены 2 шт. у Waveshare по $10.79, заявка на приём в JLCPCB подана 2026-12-27
U4 | C71045 | TPS61169DCKR | TI | Extended | 0.4159 | 4620 |
U101 U102 | C3220446 | MAX6921AUI+ | Analog Devices | Extended | 26.1526 | 7 | не больше 5 в заказ
"""
ROWS = [[c.strip() for c in l.split('|')] for l in T.strip().splitlines()]
PART = {ref: dict(zip(('lcsc', 'mpn', 'maker', 'kind', 'price', 'stock', 'note'), r[1:])) for r in ROWS for ref in r[0].split()}
# не из JLCPCB: покупаются отдельно или уже есть
OWN = {'J1': 'отверстия под провода: паять самому', 'A1': 'плата YD-ESP32-23, есть, вставить в гнёзда', 'DS101': 'стекло старых часов, есть'}
# два гнезда под плату S3, высота 8.5 мм. В схеме это отверстия самой A1, для завода у гнёзд свои обозначения без дефиса: «A1-1» JLCPCB читает как диапазон
SOCKET = {'A1': dict(refs=('J5', 'J6'), lcsc='C41376161', mpn='HC-PM254-8.5H-1x22PZ', kind='Extended', price='0.2247', stock='21172', pins=22)}
# На сколько градусов довернуть деталь для JLCPCB: у его библиотеки другой нулевой угол, чем у KiCad.
# Углы сверены 2026-12-24 с местами ножек в библиотеке JLCPCB (EasyEDA), у части деталей ещё и по предпросмотру. С поправками предпросмотр не смотрели. L2 без полярности.
ROT = {'C3192337': -90, 'C71045': 180, 'C717458': 180, 'C40919': 180, 'C2071868': 180, 'C3220446': -90}   # U1, U4, D2, D5 и D6, U2, U101 и U102.
# Начало координат детали в библиотеке JLCPCB не там, где у нашего места. Сдвиг в мм в осях детали при угле 0, y вниз
SHIFT = {'C1973218': (1.91, 0), 'C506794': (0, -.22)}   # D1, J3
