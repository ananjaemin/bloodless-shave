#!/usr/bin/env python3
"""dist/game.wasm, 글꼴, 셰이더, 스크립트를 한 파일로 묶는다. dist/index.html(한국어)과 dist/en.html(영어)."""
import base64, json, pathlib, re, subprocess, urllib.request
root = pathlib.Path(__file__).resolve().parent.parent
web, dist, cache = root / 'web', root / 'dist', root / 'web' / 'fonts'
GF = 'https://github.com/google/fonts/raw/main/ofl/'
FONTS = [  # (CSS 이름, 굵기, 원본, 파일)
    ('Hyeon', '400', GF + 'dohyeon/DoHyeon-Regular.ttf', 'DoHyeon.ttf'),
    ('Plex', '400', GF + 'ibmplexsanskr/IBMPlexSansKR-Regular.ttf', 'PlexKR-Regular.ttf'),
    ('Plex', '600', GF + 'ibmplexsanskr/IBMPlexSansKR-SemiBold.ttf', 'PlexKR-SemiBold.ttf'),
    ('Mono', '500', GF + 'ibmplexmono/IBMPlexMono-Medium.ttf', 'PlexMono-Medium.ttf'),
]
page, js = (web / 'index.html').read_text(), (web / 'shell.js').read_text()
texts = json.loads((web / 'text.json').read_text())
assert texts['ko'].keys() == texts['en'].keys(), texts['ko'].keys() ^ texts['en'].keys()
wasm = base64.b64encode((dist / 'game.wasm').read_bytes()).decode()
cache.mkdir(exist_ok=True)
for lang, name in {'ko': 'index.html', 'en': 'en.html'}.items():
    text = texts[lang]
    chars = ''.join(sorted(set(json.dumps(text, ensure_ascii=False)) | set(map(chr, range(32, 127)))))
    (cache / f'chars-{lang}.txt').write_text(chars)
    css = ''
    for family, weight, url, file in FONTS:
        src = cache / file
        if not src.exists():
            urllib.request.urlretrieve(url, src)
        out = cache / f'{src.stem}-{lang}.woff2'
        subprocess.run(['uvx', '--from', 'fonttools[woff]', 'pyftsubset', str(src), f'--text-file={cache / f"chars-{lang}.txt"}',
                        '--flavor=woff2', '--layout-features=*', f'--output-file={out}'], check=True, capture_output=True)
        css += f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:block;src:url(data:font/woff2;base64,{base64.b64encode(out.read_bytes()).decode()})format("woff2")}}\n'
    html = re.sub(r'\{\{(\w+)\}\}', lambda m: text[m[1]], page)
    for key, part in {'/*FONTS*/': css, '/*CSS*/': (web / 'style.css').read_text(), '/*TEXT*/': f'const TEXT={json.dumps(text, ensure_ascii=False)};', '/*WASM*/': f"const WASM='{wasm}';",
                      '/*SHADERS*/': (web / 'shaders.js').read_text().rstrip() + ';', '/*RENDER*/': (web / 'render.js').read_text(), '/*SHELL*/': js}.items():
        assert html.count(key) == 1, key
        html = html.replace(key, part)
    (dist / name).write_text(html)
    print(f'dist/{name} {len(html.encode())/1024:.0f} KB (wasm {(dist/"game.wasm").stat().st_size/1024:.0f} KB)')
