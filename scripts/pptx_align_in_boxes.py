#!/usr/bin/env python3
"""
PPTX에서 박스(카드, 띠, 배지) 안의 글자를 박스와 정렬하는 스크립트.
pptx_fit_boxes.py 를 먼저 실행한 뒤(글상자가 글자 크기에 맞춰진 상태) 실행한다.

사용법:
    python3 scripts/pptx_align_in_boxes.py <입력.pptx> [출력.pptx]   (출력 생략 시 <입력>-aligned.pptx)

동작:
1. 배경이 있는 박스 안에 글상자가 한 줄(가로로 나란한 한 행)만 들어 있으면, 그 글상자들을 박스의 세로 가운데에 맞춘다.
   글이 가운데 정렬이고 박스 안에 혼자 있으면 가로도 박스 가운데에 맞춘다.
2. 박스 안에 글상자가 하나뿐이고 여러 줄이어도, 박스 높이가 글 높이의 3배 이하면 세로 가운데에 맞춘다.
3. 배경이 있는 도형에 직접 쓴 한 문단 글은 세로 가운데 정렬(anchor=ctr)로 둔다.
4. 제목 옆 얇은 장식 바는 바로 옆 한 줄 글자와 세로 가운데를 맞춘다.
제목+본문처럼 여러 행이 쌓인 카드는 건드리지 않는다.
"""
import sys
from pptx import Presentation
from pptx.oxml.ns import qn
E = 12700
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"

def G(sh): return [(v or 0) / E for v in (sh.left, sh.top, sh.width, sh.height)]
def txt(sh): return sh.text_frame.text.strip() if sh.has_text_frame else ""
def filled(sh):
    sp = sh._element.find(qn("p:spPr"))
    return sp is not None and (sp.find(qn("a:solidFill")) is not None or sp.find(qn("a:gradFill")) is not None)
def one_line(sh):
    ps = [p for p in sh._element.iter(A + "p") if "".join(t.text or "" for t in p.iter(A + "t")).strip()]
    return len(ps) == 1 and ps[0].find(A + "br") is None
def algn(sh):
    for p in sh._element.iter(A + "p"):
        pp = p.find(A + "pPr")
        return pp.get("algn", "l") if pp is not None else "l"
    return "l"

def main():
    src = sys.argv[1]; dst = sys.argv[2] if len(sys.argv) > 2 else src[:-5] + "-aligned.pptx"
    prs = Presentation(src); W = prs.slide_width / E; H = prs.slide_height / E
    n_row = n_one = n_self = n_bar = 0
    for s in prs.slides:
        shapes = [sh for sh in s.shapes if sh.shape_type != 6 and sh.width is not None]
        conts = [sh for sh in shapes if sh.shape_type != 13 and filled(sh) and not txt(sh)
                 and G(sh)[2] >= 14 and G(sh)[3] >= 14 and not (G(sh)[2] >= W * 0.97 and G(sh)[3] >= H * 0.9)]
        texts = [sh for sh in shapes if sh.shape_type != 13 and txt(sh) and not filled(sh)]
        owner = {}
        for t in texts:
            x, y, w, h = G(t); cx, cy = x + w / 2, y + h / 2
            inside = [c for c in conts if G(c)[0] - 2 <= cx <= G(c)[0] + G(c)[2] + 2 and G(c)[1] - 2 <= cy <= G(c)[1] + G(c)[3] + 2]
            if inside:
                c = min(inside, key=lambda c: G(c)[2] * G(c)[3]); owner.setdefault(id(c), (c, []))[1].append(t)
        for c, ts in owner.values():
            cx, cy, cw, chh = G(c)
            # other visible things inside the box (pictures, sub-boxes) mean a composed layout: skip unless tiny accents
            inner = [o for o in conts if o is not c and G(o)[2] * G(o)[3] < cw * chh and cx - 2 <= G(o)[0] + G(o)[2] / 2 <= cx + cw + 2
                     and cy - 2 <= G(o)[1] + G(o)[3] / 2 <= cy + chh + 2 and min(G(o)[2], G(o)[3]) > 10]
            tops = [G(t)[1] for t in ts]; bots = [G(t)[1] + G(t)[3] for t in ts]
            single_row = max(tops) < min(bots) and all(one_line(t) for t in ts)
            xs = sorted((G(t)[0], G(t)[0] + G(t)[2]) for t in ts)
            if any(xs[i][1] > xs[i + 1][0] + 2 for i in range(len(xs) - 1)): single_row = False   # 가로로 겹치면 위아래로 쌓인 글이다
            if single_row and not inner:
                for t in ts:
                    x, y, w, h = G(t); ny = cy + (chh - h) / 2
                    if abs(ny - y) > 0.7: t.top = int(ny * E)
                    if len(ts) == 1 and algn(t) == "ctr":
                        nx = cx + (cw - w) / 2
                        if abs(nx - x) > 0.7: t.left = int(nx * E)
                n_row += 1
            elif len(ts) == 1 and not inner and chh <= G(ts[0])[3] * 3:
                t = ts[0]; x, y, w, h = G(t); ny = cy + (chh - h) / 2
                if abs(ny - y) > 0.7 and ny >= cy: t.top = int(ny * E); n_one += 1
        for sh in shapes:
            if sh.shape_type != 13 and filled(sh) and txt(sh) and one_line(sh):
                bp = sh._element.find(qn("p:txBody")).find(qn("a:bodyPr"))
                if bp.get("anchor") != "ctr": bp.set("anchor", "ctr"); n_self += 1
        bars = [sh for sh in shapes if sh.shape_type != 13 and filled(sh) and not txt(sh) and G(sh)[2] <= 8 and 12 <= G(sh)[3] <= 90]
        for b in bars:
            bx, by, bw, bh = G(b)
            near = [t for t in texts if one_line(t) and 0 <= G(t)[0] - (bx + bw) <= 24 and G(t)[1] < by + bh and by < G(t)[1] + G(t)[3]]
            if len(near) == 1:
                t = near[0]; x, y, w, h = G(t); nby = y + h / 2 - bh / 2
                if abs(nby - by) > 0.7: b.top = int(nby * E); n_bar += 1
    prs.save(dst)
    print(f"{dst}: 한 행 정렬 {n_row}개 박스, 단독 글 정렬 {n_one}개, 도형 자체 글 {n_self}개, 장식 바 {n_bar}개")

if __name__ == "__main__":
    main()
