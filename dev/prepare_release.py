#!/usr/bin/env python3
"""Prepare manifest and a deterministic Foundry package directory for GitHub release.
Usage: python3 prepare_release.py OWNER/REPO SOURCE_DIR OUTPUT_DIR
Only files belonging to the module are included (no world data/credentials).
"""
import json, pathlib, sys, shutil, zipfile, re
repo, source, output = sys.argv[1:]
if not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',repo):
    raise SystemExit('Invalid GitHub repository.')
source=pathlib.Path(source); output=pathlib.Path(output)
output.mkdir(parents=True,exist_ok=True)
manifest=json.loads((source/'module.json').read_text())
version=manifest['version']
if not re.fullmatch(r'\d+\.\d+\.\d+',version): raise SystemExit('Expected semantic version.')
url='https://github.com/'+repo
manifest.update(url=url,manifest=url+'/releases/latest/download/module.json',download=url+f'/releases/download/v{version}/module.zip')
encoded=json.dumps(manifest,ensure_ascii=False,indent=2)+'\n'
(output/'module.json').write_text(encoded)
with zipfile.ZipFile(output/'module.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('module.json',encoded)
    for directory in ('scripts','styles'):
        for f in sorted((source/directory).rglob('*')):
            if f.is_file() and not f.is_symlink(): z.write(f,f.relative_to(source).as_posix())
    z.write(source/'README.md','README.md')
print(f'v{version}: {output / "module.json"}, {output / "module.zip"}')
