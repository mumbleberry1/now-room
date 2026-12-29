#!/usr/bin/env python3
"""배포 전에 실행: 브라우저가 옛 파일을 쓰지 않게 주소에 내용 지문을 붙인다."""
import hashlib, pathlib, re
root = pathlib.Path(__file__).parent.parent
files = [*sorted((root / 'js').glob('*.js')), root / 'css/style.css', root / 'index.html']
strip = lambda s: re.sub(r'\?v=[0-9a-f]{8}', '', s)
v = hashlib.sha1(''.join(strip(f.read_text('utf-8')) for f in files).encode()).hexdigest()[:8]
for f in files:
    s = strip(f.read_text('utf-8'))
    s = re.sub(r"(from '\./[a-z]+\.js)'", rf"\1?v={v}'", s) if f.suffix == '.js' else re.sub(r'((?:css|js)/[a-z]+\.(?:css|js))"', rf'\1?v={v}"', s)
    f.write_text(s, 'utf-8')
print(v)
