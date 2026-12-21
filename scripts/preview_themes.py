"""preview.html 을 바탕으로 색감 비교용 사본(preview-mono/navy/bronze/green.html)을 만든다.
preview.html 을 고친 뒤 다시 실행한다: python3 scripts/preview_themes.py
보라 토큰과 코드에 직접 적힌 보라 색값을 각 색감으로 바꾸고, 빛 번짐(--glow)은 끈다. 검토용이라 메인에는 쓰지 않는다"""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
TH = {
 'mono':   dict(hero_hi='#17151F', hero_bg='#0E0D14', hero_lo='#08080C', dark_rgb='14,13,20', pri='#4A1BD0', pri_d='#2E0F9E', sec='#6E4AE8', acc='#B9A4FF',
                pri_rgb='74,27,208', sec_rgb='110,74,232', pale_rgb='185,164,255', page='#FFFFFF', tint='#F5F5F7', tint2='#EFEFF3', line='#E8E8EE',
                ink='#111014', ink2='#3A3940', inks='#6E6D76', od='#F5F5F7', od2='#D8D7DE', od3='#AEADB8', od4='#8E8D98'),
 'navy':   dict(hero_hi='#13203A', hero_bg='#0C1628', hero_lo='#070D19', dark_rgb='12,22,40', pri='#16325C', pri_d='#0C1F3D', sec='#3E5E8A', acc='#C6D4E8',
                pri_rgb='22,50,92', sec_rgb='62,94,138', pale_rgb='198,212,232', page='#FFFFFF', tint='#F3F5F8', tint2='#ECF0F5', line='#E1E6ED',
                ink='#0E1626', ink2='#344054', inks='#667085', od='#F2F4F7', od2='#D0D5DD', od3='#98A2B3', od4='#7D8799'),
 'bronze': dict(hero_hi='#1A1918', hero_bg='#121110', hero_lo='#0A0A09', dark_rgb='18,17,16', pri='#1A1918', pri_d='#000000', sec='#8C6A45', acc='#C8A57A',
                pri_rgb='26,25,24', sec_rgb='140,106,69', pale_rgb='200,165,122', page='#FFFFFF', tint='#F6F4F1', tint2='#EFEBE6', line='#E6E1DA',
                ink='#141312', ink2='#3D3A36', inks='#716C66', od='#F5F3F0', od2='#D9D4CD', od3='#ABA59D', od4='#8E8880'),
 'green':  dict(hero_hi='#16302A', hero_bg='#0E221D', hero_lo='#081612', dark_rgb='14,34,29', pri='#174034', pri_d='#0D2A22', sec='#4A7366', acc='#D6C9A8',
                pri_rgb='23,64,52', sec_rgb='74,115,102', pale_rgb='214,201,168', page='#FFFFFF', tint='#F3F5F2', tint2='#EBEFEA', line='#E0E6E0',
                ink='#101714', ink2='#36403B', inks='#69736E', od='#F2F5F3', od2='#CFD8D3', od3='#9CAAA3', od4='#83908A'),
}
src = (ROOT / 'preview.html').read_text(encoding='utf-8')
for name, t in TH.items():
    s = src
    for a, b in [('91,46,224', t['pri_rgb']), ('58,22,184', t['pri_rgb']), ('139,108,240', t['sec_rgb']), ('201,189,240', t['pale_rgb']),
                 ('23,8,56', t['dark_rgb']), ('14,5,33', '0,0,0'), ('42,15,110', t['dark_rgb'])]:
        s = s.replace(f'rgba({a},', f'rgba({b},')
    for a, b in [('#5B2EE0', t['pri']), ('#8B6CF0', t['sec']), ('#C9BDF0', t['od3']), ('#E4DDFA', t['od2']), ('#170838', t['hero_bg']), ('#2A0F6E', t['hero_hi']),
                 ('#1D0A4C', t['hero_bg']), ('#F3F0FE', t['tint']), ('#CFC3F4', t['line']), ('#C9B8F5', t['line']), ('#E4DBFB', t['tint2']), ('#E9E2FC', t['tint2']),
                 ('#E2D9FB', t['tint2']), ('#EEE9FB', t['tint']), ('#ECE8F6', t['tint2']), ('#F5F2FF', t['od']), ('#FFD84D', t['acc']), ('#FFE9A3', t['acc'])]:
        s = s.replace(a, b)
    root = (f":root{{--hero-hi:{t['hero_hi']};--hero-bg:{t['hero_bg']};--hero-lo:{t['hero_lo']};--glow1:rgba(0,0,0,0);--glow2:rgba(0,0,0,0);"
            f"--violet:{t['pri']};--violet-dark:{t['pri_d']};--lavender:{t['sec']};--accent:{t['acc']};--page-bg:{t['page']};--lavender-bg:{t['tint']};"
            f"--violet-bg:{t['tint2']};--line:{t['line']};--card-border:{t['line']};--ink:{t['ink']};--ink-2:{t['ink2']};--ink-soft:{t['inks']};"
            f"--on-dark:{t['od']};--on-dark-2:{t['od2']};--on-dark-3:{t['od3']};--on-dark-4:{t['od4']}}}")
    s = s.replace('</head>', f'<style id="pv-theme">{root}</style>\n</head>', 1)
    (ROOT / f'preview-{name}.html').write_text(s, encoding='utf-8')
    print('wrote', f'preview-{name}.html')
