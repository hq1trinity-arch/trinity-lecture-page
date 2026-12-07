#!/usr/bin/env python3
"""
PPTX 글상자의 자동 줄바꿈을 켜고, 폭을 '담긴 박스의 안쪽 폭'에 맞추는 스크립트.
글자를 고치거나 늘렸을 때 박스(카드, 띠) 밖으로 삐져나가지 않고 박스 폭에서 줄이 바뀌게 한다.
pptx_fit_boxes.py, pptx_align_in_boxes.py 뒤에 마지막으로 실행한다.

사용법:
    python3 scripts/pptx_wrap_to_boxes.py <입력.pptx> [출력.pptx]   (출력 생략 시 <입력>-wrap.pptx)

동작 (배경 없는 글상자만 대상, 표와 도형 자체 글은 원래 줄바꿈됨):
- 글상자가 들어 있는 가장 작은 박스를 찾아, 박스 안쪽 여백을 뺀 폭까지 글상자를 넓힌다.
  오른쪽에 같은 줄의 다른 요소가 있으면 그 앞까지만 넓힌다. 박스가 없으면 슬라이드 오른쪽 여백까지.
- 왼쪽 정렬은 왼쪽을 고정하고 오른쪽으로, 오른쪽 정렬은 반대로, 가운데 정렬은 좌우 대칭으로 넓힌다.
  그래서 화면에 보이는 글자 위치는 바뀌지 않는다. 폭은 줄이지 않는다.
- 자동 줄바꿈(wrap=square)을 켠다. 직접 넣은 줄바꿈은 그대로 둔다.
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
def algn(sh):
    for p in sh._element.iter(A + "p"):
        pp = p.find(A + "pPr")
        return pp.get("algn", "l") if pp is not None else "l"
    return "l"

def main():
    src = sys.argv[1]; dst = sys.argv[2] if len(sys.argv) > 2 else src[:-5] + "-wrap.pptx"
    prs = Presentation(src); W = prs.slide_width / E; H = prs.slide_height / E
    M = W * 0.042                      # slide side margin
    n_on = n_wide = 0
    for s in prs.slides:
        shapes = [sh for sh in s.shapes if sh.shape_type != 6 and sh.width is not None]
        conts = [sh for sh in shapes if sh.shape_type != 13 and filled(sh) and not txt(sh) and G(sh)[2] >= 30 and G(sh)[3] >= 14
                 and not (G(sh)[2] >= W * 0.97 and G(sh)[3] >= H * 0.9)]
        solids = [sh for sh in shapes if sh.shape_type == 13 or txt(sh) or (filled(sh) and min(G(sh)[2], G(sh)[3]) > 3)]
        for t in shapes:
            if t.shape_type == 13 or not txt(t) or filled(t) or not t.has_text_frame: continue
            if getattr(t, "is_placeholder", False): pass
            bp = t._element.find(qn("p:txBody")).find(qn("a:bodyPr"))
            if bp.get("vert") not in (None, "horz"): continue
            x, y, w, h = G(t); cx, cy = x + w / 2, y + h / 2
            inside = [c for c in conts if G(c)[0] - 2 <= cx <= G(c)[0] + G(c)[2] + 2 and G(c)[1] - 2 <= cy <= G(c)[1] + G(c)[3] + 2]
            if inside:
                c = min(inside, key=lambda c: G(c)[2] * G(c)[3]); gx, gy, gw, gh = G(c)
                pad = max(6, min(24, x - gx)) if x - gx > 0 else 8
                left, right = gx + pad, gx + gw - pad
            else:
                c = None; left, right = M, W - M
                if x < left: left = x
                if x + w > right: right = x + w
            for o in solids:                       # stop at neighbours on the same line
                if o is t or o is c: continue
                ox, oy, ow, oh = G(o)
                if c is not None and o in conts and ox <= x and ox + ow >= x + w and oy <= y and oy + oh >= y + h: continue   # an outer container
                if oy < y + h - 1 and y + 1 < oy + oh:
                    if ox >= x + w - 2: right = min(right, ox - 6)
                    if ox + ow <= x + 2: left = max(left, ox + ow + 6)
            al = algn(t); nx, nw = x, w
            if al == "l": nw = max(w, right - x)
            elif al == "r": nx = min(x, left); nw = x + w - nx
            else:
                half = min(cx - left, right - cx)
                if half * 2 > w: nx, nw = cx - half, half * 2
            if nw > w + 1:
                t.left = int(nx * E); t.width = int(nw * E); n_wide += 1
            if bp.get("wrap") != "square": bp.set("wrap", "square"); n_on += 1
    prs.save(dst)
    print(f"{dst}: 자동 줄바꿈 켬 {n_on}개, 박스 폭에 맞춰 넓힘 {n_wide}개")

if __name__ == "__main__":
    main()
