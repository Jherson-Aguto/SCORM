from pathlib import Path
import zipfile, subprocess, os, json
os.chdir(Path(__file__).parent)
ext=Path('Extension')
subprocess.run(['source/node_modules/.bin/esbuild','source/app.js','--bundle','--minify','--outfile=Extension/app.js'],check=True)
licenses=[]
for name in 'docx jszip fflate nanoid lie immediate pako readable-stream isarray inherits core-util-is process-nextick-args util-deprecate safe-buffer setimmediate string_decoder'.split():
 folder=Path('source/node_modules')/name
 if folder.exists():
  for f in folder.iterdir():
   if f.name.lower().startswith(('license','licence')) and f.is_file():licenses.append(name+'\n'+f.read_text(errors='replace'))
(ext/'Third-party notices.txt').write_text('\n\n'.join(licenses))
with zipfile.ZipFile('site/SCORM-Helper.zip','w',zipfile.ZIP_DEFLATED) as z:
 for file in ['manifest.json','start.js','report.html','app.js','Third-party notices.txt']:
  z.write(ext/file,'SCORM-Helper/'+file)
