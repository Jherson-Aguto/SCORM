# SCORM Report Helper

[Installation guide](https://scorm.jhersonaguto.dev/) · [Download the extension](https://scorm.jhersonaguto.dev/SCORM-Helper.zip)

SCORM Report Helper collects completed Progress screenshots from STI eLMS and creates a Word report and HTML checklist locally in your browser.

The public ZIP contains an unpacked desktop browser extension. For offline installation extract site/SCORM-Helper.zip, open chrome://extensions or edge://extensions, enable Developer mode, click Load unpacked, and choose the folder containing manifest.json.

Use your own instructor login on STI eLMS. Open any class's Modules page, click the extension, enter your complete Progress name, select classes, and keep the tab active. Download the ZIP before closing the popup. Retry only retains completed screenshots in that window. Start over to refresh everything. Review images before distributing. Do not share account data or reports with the hosting site.

## Maintenance

- Extension/ contains the loadable extension. Edit source/app.js and rebuild to update Extension/app.js.
- On Linux run `cd source && npm ci && cd ..` to restore dependencies if needed. Run `python3 build.py` to rebuild site/SCORM-Helper.zip.
- Run `source/node_modules/.bin/playwright-core install chromium` and then `node test.mjs` for a synthetic Chromium test. It requires a graphical Linux session and xdotool. It opens a temporary browser, intercepts the eLMS routes with fictional fixtures, tests retry, and saves a sample ZIP under /tmp.
- Only site/ is served by the static Cloudflare Worker. Use `source/node_modules/.bin/wrangler deploy` from this folder to publish changes after checking those files. No runtime backend is required.
- Increment the manifest and website versions before releasing an update. Users manually replace the extracted extension files and reload it. No browser store listing is configured.
