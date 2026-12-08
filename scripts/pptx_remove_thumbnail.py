#!/usr/bin/env python3
"""
PPTX 안에 저장된 미리보기 그림(docProps/thumbnail.jpeg)을 지우는 스크립트.

PowerPoint로 저장한 보통 파일에는 미리보기 그림이 들어 있지 않고, 윈도우 탐색기가 첫 장을 직접 그려서 보여 준다.
python-pptx로 새로 만든 파일에는 빈 흰색 그림이 들어 있어 미리보기가 흰 화면으로 나오고,
직접 만든 그림을 넣으면 탐색기에서 위쪽과 왼쪽에 흰 줄이 생긴다. 그래서 그림을 넣지 않고 지운다.

사용법:
    python3 scripts/pptx_remove_thumbnail.py <파일.pptx> [출력.pptx]   (출력 생략 시 입력 파일을 덮어쓴다)
"""
import re, shutil, sys, zipfile

def main():
    src = sys.argv[1]; dst = sys.argv[2] if len(sys.argv) > 2 else src
    zi = zipfile.ZipFile(src); tmp = dst + ".tmp"; zo = zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED); n = 0
    for it in zi.infolist():
        if re.match(r"docProps/thumbnail\.\w+$", it.filename, re.I): n += 1; continue
        d = zi.read(it.filename)
        if it.filename == "_rels/.rels":
            d = re.sub(r'<Relationship [^>]*relationships/metadata/thumbnail"[^>]*/>', "", d.decode()).encode()
        zo.writestr(it, d)
    zo.close(); zi.close(); shutil.move(tmp, dst)
    print(f"{dst}: 저장된 미리보기 그림 {n}개 삭제")

if __name__ == "__main__":
    main()
