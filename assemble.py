"""Publish only the public ranking artifacts consumed by Carol."""
import hashlib
import json
from pathlib import Path
import shutil


def assemble(source, dest):
    manifest = json.loads((source/'v2/manifest.json').read_text())
    if not manifest['game_count'] or not manifest['taptap_made_game_count']:
        raise ValueError('empty snapshot')
    (dest/'v2').mkdir(exist_ok=True, parents=True)
    for key in ('analysis','analysis_made','visual','changes','quality'):
        filename = manifest[key+'_file']
        if Path(filename).name != filename:
            raise ValueError(key)
        raw = (source/'v2'/filename).read_bytes()
        if hashlib.sha256(raw).hexdigest() != manifest[key+'_sha256']:
            raise ValueError('incomplete snapshot: '+key)
        content = json.loads(raw)
        if key == 'analysis_made' and (not content['games'] or not content['boards']['hot']):
            raise ValueError('empty maker rankings')
        (dest/'v2'/filename).write_bytes(raw)
    shutil.copyfile(source/'v2/manifest.json', dest/'v2/manifest.json')
    meta = json.loads((source/'meta.json').read_text())
    for name in ['meta.json','rankings.json'] + [
        f'rankings-{platform}-{board}.json'
        for platform in ('android','ios') for board in meta['platforms'][platform]
    ]:
        if Path(name).name != name:
            raise ValueError('bad chart path')
        raw = (source/name).read_bytes()
        json.loads(raw)
        (dest/name).write_bytes(raw)
    print(manifest['updated_at'], manifest['game_count'], 'games')


if __name__ == '__main__':
    assemble(Path('engine/app/data'), Path('site/data'))
