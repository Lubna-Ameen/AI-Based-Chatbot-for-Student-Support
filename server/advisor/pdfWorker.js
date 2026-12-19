const {parentPort, workerData} = require('worker_threads');
const path = require('path');
async function extract() {
  const {getDocument} = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const assets = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const task = getDocument({data: Uint8Array.from(workerData), isEvalSupported: false,
    standardFontDataUrl: path.join(assets,'standard_fonts').replace(/\\/g,'/') + '/',
    cMapUrl: path.join(assets,'cmaps').replace(/\\/g,'/') + '/', cMapPacked: true,
    useSystemFonts: false, disableFontFace: true, verbosity: 0});
  const doc = await task.promise;
  let text = '', extractedPages = 0;
  const pageTexts = [];
  try {
    for (let number = 1; number <= Math.min(doc.numPages,60) && text.length < 100000; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => typeof item.str === 'string' ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('')
        .slice(0, 100000 - text.length);
      pageTexts.push({ page: number, text: pageText });
      text += pageText + '\n\n';
      extractedPages++;
      page.cleanup();
    }
    return {text: text.slice(0,100000), pages: doc.numPages, extractedPages, pageTexts};
  } finally { await task.destroy(); }
}
extract().then(result => parentPort.postMessage(result))
  .catch(() => parentPort.postMessage({error: 'PDF could not be read. It may be damaged, encrypted or unsupported.'}));
