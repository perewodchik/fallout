"""Числа словами по-русски: замена пакету num2words, если он не установлен. Количественные и порядковые (именительный, мужской род)."""
ONES = "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать".split()
TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"]
HUNDREDS = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"]
ORD = "нулевой первый второй третий четвёртый пятый шестой седьмой восьмой девятый десятый одиннадцатый двенадцатый тринадцатый четырнадцатый пятнадцатый шестнадцатый семнадцатый восемнадцатый девятнадцатый".split()
ORD_TENS = ["", "", "двадцатый", "тридцатый", "сороковой", "пятидесятый", "шестидесятый", "семидесятый", "восьмидесятый", "девяностый"]
ORD_HUNDREDS = ["", "сотый", "двухсотый", "трёхсотый", "четырёхсотый", "пятисотый", "шестисотый", "семисотый", "восьмисотый", "девятисотый"]


def _three(n: int, fem: bool = False) -> list[str]:
    out = [HUNDREDS[n // 100]] if n >= 100 else []
    n %= 100
    if n >= 20:
        out.append(TENS[n // 10])
        n %= 10
    if n:
        out.append({1: "одна", 2: "две"}[n] if fem and n in (1, 2) else ONES[n])
    return out


def _form(n: int, one: str, few: str, many: str) -> str:
    if 11 <= n % 100 <= 14:
        return many
    return one if n % 10 == 1 else few if 2 <= n % 10 <= 4 else many


def num2words(n: int, lang: str = "ru", to: str = "cardinal") -> str:
    n = int(n)
    if n < 0:
        return "минус " + num2words(-n, lang, to)
    if n >= 10 ** 9:
        raise ValueError("слишком большое число")
    if to == "ordinal":
        low = n % 100
        if n < 20:
            return ORD[n]
        if low == 0 and n % 1000:
            last, head = ORD_HUNDREDS[n % 1000 // 100], n - n % 1000
        elif low == 0:
            if n == 1000:
                return "тысячный"
            if n in (2000, 3000):
                return {2000: "двухтысячный", 3000: "трёхтысячный"}[n]
            raise ValueError("порядковое не поддержано")
        elif low < 20:
            last, head = ORD[low], n - low
        elif low % 10 == 0:
            last, head = ORD_TENS[low // 10], n - low
        else:
            last, head = ORD[low % 10], n - low % 10
        return f"{num2words(head)} {last}" if head else last
    if n == 0:
        return ONES[0]
    out = []
    if n >= 10 ** 6:
        k = n // 10 ** 6
        out += _three(k) + [_form(k, "миллион", "миллиона", "миллионов")]
    k = n // 1000 % 1000
    if k:
        out += _three(k, True) + [_form(k, "тысяча", "тысячи", "тысяч")]
    return " ".join(out + _three(n % 1000))


if __name__ == "__main__":
    assert num2words(21000) == "двадцать одна тысяча" and num2words(212) == "двести двенадцать" and num2words(5_012_000) == "пять миллионов двенадцать тысяч"
    assert num2words(2077, to="ordinal") == "две тысячи семьдесят седьмой" and num2words(163, to="ordinal") == "сто шестьдесят третий" and num2words(40, to="ordinal") == "сороковой"
    print("числа словами: порядок")
