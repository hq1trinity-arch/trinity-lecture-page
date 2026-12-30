#!/usr/bin/env python3
"""preview-s2.html 전용 Pretendard 경량 글꼴을 만든다.

페이지에 쓰인 글자(+ 영문, 숫자, 기본 기호)만 남긴 가변 글꼴
assets/fonts/pretendard-s2.woff2 를 만들고, preview-s2.html 의
@font-face unicode-range 를 그 글자 목록으로 바꾼다.
목록에 없는 글자는 원본 PretendardVariable.woff2 에서 자동으로 받아 쓰므로
글자를 고친 뒤 다시 돌리지 않아도 깨지지는 않지만, 그 글자 때문에 2MB 원본을 받게 된다.
페이지 문구를 고치면 이 스크립트를 다시 돌린다:  python3 scripts/subset_font_s2.py
의존성: pip install fonttools brotli
"""
import re, subprocess, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / 'preview-s2.html'
SRC = ROOT / 'assets/fonts/PretendardVariable.woff2'
OUT = ROOT / 'assets/fonts/pretendard-s2.woff2'

html = PAGE.read_text(encoding='utf-8')
cps = {ord(c) for c in html if ord(c) > 0x7F}
cps |= set(range(0x20, 0x7F)) | {0x09, 0x0A, 0x0D}  # 영문, 숫자, 기본 기호 전체, 공백 문자
cps |= {0xA0, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2013, 0x300C, 0x300D, 0x2192, 0xB7}
cps = sorted(c for c in cps if not (0xD800 <= c <= 0xDFFF))

subprocess.run([sys.executable, '-m', 'fontTools.subset', str(SRC),
                '--unicodes=' + ','.join('U+%04X' % c for c in cps),
                '--layout-features=*', '--flavor=woff2', '--output-file=' + str(OUT)], check=True)

from fontTools.ttLib import TTFont

def to_ranges(cs):
    """연속 구간으로 묶은 unicode-range 문자열"""
    cs = sorted(cs)
    out, start, prev = [], cs[0], cs[0]
    for c in cs[1:] + [None]:
        if c is not None and c == prev + 1:
            prev = c
            continue
        out.append('U+%X' % start if start == prev else 'U+%X-%X' % (start, prev))
        if c is not None:
            start = prev = c
    return out

# 원본 글꼴에 없는 글자(예: 前)는 두 @font-face 어디에도 넣지 않는다.
# 넣어 두면 브라우저가 그 글자를 찾으려고 2MB 원본을 받은 뒤 결국 시스템 글꼴로 그린다.
full = set(TTFont(str(SRC)).getBestCmap())
sub = [c for c in cps if c in full]
ranges = to_ranges(sub)
ur, fur = ','.join(ranges), ','.join(to_ranges(full))

new, n = re.subn(r"(src:url\('assets/fonts/pretendard-s2\.woff2'\)[^}]*?unicode-range:)[^;}]*", lambda m: m.group(1) + ur, html)
new, n2 = re.subn(r"(src:url\('assets/fonts/PretendardVariable\.woff2'\)[^}]*?font-display:swap)(;unicode-range:[^;}]*)?", lambda m: m.group(1) + ';unicode-range:' + fur, new)
if n != 1 or n2 != 1:
    sys.exit('preview-s2.html 에서 @font-face 두 개를 찾지 못했습니다')
PAGE.write_text(new, encoding='utf-8')
print('글자 %d개, %d KB, unicode-range %d구간, 원본에 없는 글자: %s' % (len(sub), OUT.stat().st_size // 1024, len(ranges), ''.join(chr(c) for c in cps if c not in full and c >= 0x20) or '없음'))
