"""Regenerate the bundled Han fallback with fonttools==4.61.1.

Pass the original NotoSansCJKsc-Regular.otf from notofonts/noto-cjk,
tag Sans2.004 (523d033d6cb47f4a80c58a35753646f5c3608a78), at
Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf.
Normal builds consume the committed subset and require no font tooling.
"""
import argparse
import hashlib
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SHA256 = '2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b'
OUTPUT = ROOT / 'native/fonts/CubeHan-Regular.otf'


def interface_text():
    paths = [*(ROOT / 'src').rglob('*'), *(ROOT / 'native').glob('*')]
    text = ''.join(path.read_text(encoding='utf-8') for path in sorted(paths)
                   if path.suffix in {'.cpp', '.hpp', '.js', '.jsx', '.json'})
    return text + (ROOT / 'native/licenses/NOTICES.txt').read_text(encoding='utf-8')


def repertoire():
    # Include the first level of GB 2312 for common player / file names in addition to
    # characters that appear in Cube's interface, built-in catalog and lessons.
    chars = set(interface_text())
    for row in range(0xB0, 0xD8):
        for column in range(0xA1, 0xFF):
            chars.update(bytes((row, column)).decode('gb2312', errors='ignore'))
    return {ord(c) for c in chars} | set(range(0x20, 0x7F))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    if hashlib.sha256(args.source.read_bytes()).hexdigest() != SOURCE_SHA256:
        parser.error('Supply the pinned Sans2.004 NotoSansCJKsc-Regular.otf.')
    font = TTFont(args.source, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ['*']
    options.name_languages = ['*']
    cutter = subset.Subsetter(options=options)
    cutter.populate(unicodes=repertoire())
    cutter.subset(font)
    names = {1:'Cube Han', 2:'Regular', 3:'CubeHan-Regular-2.004',
             4:'Cube Han Regular', 6:'CubeHan-Regular', 16:'Cube Han', 17:'Regular'}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    cff = font['CFF '].cff
    cff.fontNames[0] = 'CubeHan-Regular'
    top = cff.topDictIndex[0]
    top.FullName = 'Cube Han Regular'
    top.FamilyName = 'Cube Han'
    font.save(OUTPUT)
    print(f'{OUTPUT.name}: {len(font.getBestCmap())} code points')


if __name__ == '__main__':
    main()
