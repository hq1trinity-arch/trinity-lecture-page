#!/usr/bin/env python3
"""
PPTX의 미리보기 그림(탐색기, 메신저, 메일에서 보이는 썸네일)을 첫 장 이미지로 바꾸는 스크립트.
python-pptx로 새로 만든 파일은 빈 흰색 썸네일이 들어 있어 미리보기가 흰 화면으로 나온다.

사용법:
    python3 scripts/pptx_set_thumbnail.py <파일.pptx> <첫 장 이미지.png|jpg> [출력.pptx]
    (출력 생략 시 입력 파일을 덮어쓴다)
"""
import io, re, shutil, sys, zipfile
from PIL import Image

def main():
    src, img = sys.argv[1], sys.argv[2]; dst = sys.argv[3] if len(sys.argv) > 3 else src
    im = Image.open(img).convert("RGB")
    # PDF 렌더 이미지는 가장자리에 1픽셀짜리 흰 줄이 생길 수 있어 살짝 잘라낸다 (미리보기에 흰 띠로 보임)
    w, h = im.size; cut = max(2, round(w * 0.004))
    im = im.crop((cut, cut, w - cut, h - cut))
    w, h = im.size; tw = 512; th = round(tw * h / w); im = im.resize((tw, th), Image.LANCZOS)
    # 윈도우 탐색기는 미리보기를 4:3 칸에 넣고 남는 위아래를 흰색으로 채운다.
    # 가로로 긴 장표는 위아래를 첫 줄, 끝 줄 색으로 이어 붙여 4:3으로 만들어 흰 띠가 보이지 않게 한다.
    fh = round(tw * 3 / 4)
    if th < fh:
        canvas = Image.new("RGB", (tw, fh)); top = (fh - th) // 2
        canvas.paste(im.crop((0, 0, tw, 1)).resize((tw, top)), (0, 0))
        canvas.paste(im, (0, top))
        canvas.paste(im.crop((0, th - 1, tw, th)).resize((tw, fh - top - th)), (0, top + th))
        im = canvas
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=88)
    zi = zipfile.ZipFile(src); tmp = dst + ".tmp"; zo = zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED)
    names = zi.namelist(); has = "docProps/thumbnail.jpeg" in names
    for it in zi.infolist():
        d = zi.read(it.filename)
        if it.filename == "docProps/thumbnail.jpeg": d = buf.getvalue()
        elif it.filename == "_rels/.rels" and not has:
            s = d.decode(); ids = [int(x) for x in re.findall(r'Id="rId(\d+)"', s)]
            s = s.replace("</Relationships>", '<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail" Target="docProps/thumbnail.jpeg"/></Relationships>' % (max(ids or [0]) + 1)); d = s.encode()
        elif it.filename == "[Content_Types].xml" and 'Extension="jpeg"' not in d.decode():
            d = d.decode().replace("<Default ", '<Default Extension="jpeg" ContentType="image/jpeg"/><Default ', 1).encode()
        zo.writestr(it, d)
    if not has: zo.writestr("docProps/thumbnail.jpeg", buf.getvalue())
    zo.close(); zi.close(); shutil.move(tmp, dst)
    print(f"{dst}: 미리보기 그림을 첫 장으로 교체 ({im.size[0]}x{im.size[1]})")

if __name__ == "__main__":
    main()
