#!/usr/bin/env python3
"""
PPTX 글자 박스를 글자에 맞게 줄이고, 글자 자동 맞춤을 끄는 스크립트.

사용법:
    python3 scripts/pptx_fit_boxes.py <입력.pptx> [출력.pptx]   (출력 생략 시 <입력>-fit.pptx)

동작:
1. 모든 글상자의 자동 맞춤(normAutofit, spAutoFit)을 noAutofit으로 바꾼다.
   fontScale이 걸려 있던 상자는 그 배율을 실제 글자 크기에 반영한다.
2. 배경, 테두리가 없는 글상자(눈에 보이는 박스가 아닌 것)만 크기를 바꾼다.
   - 높이: 줄 수 x 줄 간격 + 위아래 여백에 맞춘다. 세로 정렬(위, 가운데, 아래)을 지켜 글자 위치는 그대로다.
   - 폭: 한 줄짜리 글만 글자 폭(+12% 여유)에 맞추고 자동 줄바꿈을 끈다. 가로 정렬을 지켜 글자 위치는 그대로다.
     여러 줄 글은 줄바꿈이 바뀌지 않게 폭을 그대로 둔다.
3. 배경이나 테두리가 있는 카드, 표, 제목 자리표시자는 디자인 요소라 크기를 바꾸지 않는다.
글자 폭은 저장소의 Pretendard 메트릭으로 잰다.
"""
import math, sys, zipfile, re
from pathlib import Path
from lxml import etree
from PIL import ImageFont

REPO = Path(__file__).resolve().parent.parent
FONTS = REPO / "assets" / "fonts"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
EMU = 12700
_F = {}

def font(bold):
    k = bool(bold)
    if k not in _F:
        _F[k] = ImageFont.truetype(str(FONTS / ("Pretendard-Bold.otf" if k else "Pretendard-Regular.otf")), 200)
    return _F[k]

def width_pt(text, pt, bold):
    return font(bold).getlength(text) / 200 * pt

def run_props(r, defsz):
    rp = r.find(A + "rPr")
    sz = int(rp.get("sz")) / 100 if rp is not None and rp.get("sz") else defsz
    spc = int(rp.get("spc", 0)) / 100 if rp is not None else 0
    b = rp is not None and rp.get("b") == "1"
    if rp is not None:
        lat = rp.find(A + "latin")
        if lat is not None and re.search(r"Bold|SemiBold|Black|ExtraBold", lat.get("typeface", "")):
            b = True
    return sz, b, spc

def kill_autofit(root):
    n = 0
    for bp in root.iter(A + "bodyPr"):
        for tag in ("normAutofit", "spAutoFit"):
            na = bp.find(A + tag)
            if na is None: continue
            fs = na.get("fontScale")
            body = bp.getparent()
            if fs:
                k = int(fs) / 100000
                for e in body.iter(A + "rPr", A + "endParaRPr", A + "defRPr"):
                    if e.get("sz"): e.set("sz", str(max(100, int(round(int(e.get("sz")) * k / 50)) * 50)))
            ls = na.get("lnSpcReduction")
            if ls:
                k = 1 - int(ls) / 100000
                for e in body.iter(A + "spcPct"):
                    if e.getparent().tag == A + "lnSpc": e.set("val", str(int(int(e.get("val")) * k)))
            na.addprevious(etree.Element(A + "noAutofit")); bp.remove(na); n += 1
    return n

def visible_box(sp):
    spPr = sp.find(P + "spPr")
    if spPr is None: return False
    for tag in ("solidFill", "gradFill", "blipFill", "pattFill"):
        if spPr.find(A + tag) is not None: return True
    ln = spPr.find(A + "ln")
    if ln is not None and ln.find(A + "noFill") is None and (ln.find(A + "solidFill") is not None or ln.find(A + "gradFill") is not None):
        return True
    style = sp.find(P + "style")
    if style is not None and spPr.find(A + "noFill") is None:
        return True
    return False

def fit_sp(sp):
    if visible_box(sp): return 0
    nv = sp.find(P + "nvSpPr")
    if nv is not None and nv.find(P + "nvPr") is not None and nv.find(P + "nvPr").find(P + "ph") is not None: return 0
    tb = sp.find(P + "txBody"); xfrm = sp.find(P + "spPr/" + A + "xfrm")
    if tb is None or xfrm is None: return 0
    if xfrm.get("rot") not in (None, "0"): return 0
    bp = tb.find(A + "bodyPr")
    if bp.get("vert") not in (None, "horz"): return 0
    text = "".join(t.text or "" for t in tb.iter(A + "t"))
    if not text.strip(): return 0
    off = xfrm.find(A + "off"); ext = xfrm.find(A + "ext")
    x, y, w, h = (int(off.get("x")), int(off.get("y")), int(ext.get("cx")), int(ext.get("cy")))
    lI = int(bp.get("lIns", 91440)); rI = int(bp.get("rIns", 91440)); tI = int(bp.get("tIns", 45720)); bI = int(bp.get("bIns", 45720))
    inner = (w - lI - rI) / EMU
    wrap = bp.get("wrap") != "none"
    total_h = 0.0; max_line = 0.0; nlines = 0; algns = set()
    for p in tb.findall(A + "p"):
        pPr = p.find(A + "pPr")
        algns.add(pPr.get("algn", "l") if pPr is not None else "l")
        marL = (int(pPr.get("marL", 0)) + max(0, int(pPr.get("indent", 0)))) / EMU if pPr is not None else 0
        end = p.find(A + "endParaRPr")
        defsz = int(end.get("sz")) / 100 if end is not None and end.get("sz") else 18
        lnpct = 1.0; bef = aft = 0.0
        if pPr is not None:
            e = pPr.find(A + "lnSpc/" + A + "spcPct")
            if e is not None: lnpct = int(e.get("val")) / 100000
            ep = pPr.find(A + "lnSpc/" + A + "spcPts")
            for tag, var in (("spcBef", "bef"), ("spcAft", "aft")):
                q = pPr.find(A + tag + "/" + A + "spcPts")
                if q is not None:
                    if var == "bef": bef = int(q.get("val")) / 100
                    else: aft = int(q.get("val")) / 100
        segs = [[]]
        for r in p:
            if r.tag == A + "br": segs.append([])
            elif r.tag == A + "r":
                sz, b, spc = run_props(r, defsz); t = r.find(A + "t").text or ""
                segs[-1].append((t, sz, b, spc * len(t)))
        for seg in segs:
            sz = max([q[1] for q in seg] or [defsz])
            wd = sum(width_pt(t, s, b) + sp for t, s, b, sp in seg) + marL
            k = max(1, math.ceil(wd / max(inner, 1))) if (wrap and wd > inner) else 1
            max_line = max(max_line, min(wd, inner) if wrap else wd)
            nlines += k
            total_h += k * sz * 1.2 * lnpct
        total_h += bef + aft
    need_h = int((total_h * 1.04) * EMU) + tI + bI
    changed = 0
    if abs(need_h - h) > 3 * EMU:
        anc = bp.get("anchor", "t")
        if anc == "ctr": y = y + (h - need_h) // 2
        elif anc == "b": y = y + (h - need_h)
        h = need_h; changed = 1
    # 폭은 한 줄짜리 글만 줄인다. 렌더러마다 글자 폭이 조금씩 달라 12% 여유를 두고, 다시 줄바꿈되지 않게 wrap을 끈다.
    need_w = int((max_line * 1.12 + 6) * EMU) + lI + rI
    if nlines == 1 and len(tb.findall(A + "p")) == 1 and need_w < w - 4 * EMU:
        al = algns.pop() if len(algns) == 1 else "l"
        if al == "ctr": x = x + (w - need_w) // 2
        elif al == "r": x = x + (w - need_w)
        w = need_w; changed = 1
        bp.set("wrap", "none")
    off.set("x", str(x)); off.set("y", str(y)); ext.set("cx", str(w)); ext.set("cy", str(h))
    return changed

def main():
    src = sys.argv[1]; dst = sys.argv[2] if len(sys.argv) > 2 else src[:-5] + "-fit.pptx"
    zi = zipfile.ZipFile(src); zo = zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED)
    af = fit = 0
    for it in zi.infolist():
        d = zi.read(it.filename)
        if re.match(r"ppt/(slides/slide|slideLayouts/|slideMasters/)[^/]*\.xml$", it.filename):
            root = etree.fromstring(d)
            af += kill_autofit(root)
            if it.filename.startswith("ppt/slides/"):
                for sp in root.iter(P + "sp"): fit += fit_sp(sp)
            d = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
        zo.writestr(it, d)
    zo.close()
    print(f"{dst}: 자동 맞춤 끔 {af}개, 박스 맞춤 {fit}개")

if __name__ == "__main__":
    main()
