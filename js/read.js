/* Read the words in a picture on this device. The picture is not uploaded
   for the reading. The language file ships with Lumen. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenRead = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  let workerPromise = null;

  function asset(name) {
    return new URL('vendor/tesseract/' + name, document.baseURI).href;
  }

  function loadScript() {
    if (typeof Tesseract !== 'undefined') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = asset('tesseract.min.js');
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('read'));
      document.head.appendChild(script);
    });
  }

  function worker() {
    if (!workerPromise) {
      workerPromise = loadScript().then(() => Tesseract.createWorker('eng', 1, {
        workerPath: asset('worker.min.js'),
        corePath: asset('tesseract-core-simd-lstm.wasm.js'),
        langPath: new URL('vendor/tesseract/', document.baseURI).href
      })).then(async (instance) => {
        await instance.setParameters({
          tessedit_pageseg_mode: '4',
          preserve_interword_spaces: '1'
        });
        return instance;
      }).catch((err) => {
        workerPromise = null;
        throw err;
      });
    }
    return workerPromise;
  }

  function warm() {
    worker().catch(() => {});
  }

  function readBlob(blob) {
    return worker().then((instance) => instance.recognize(blob)).then((result) => (
      result && result.data && result.data.text ? result.data.text : ''
    ));
  }

  return { warm, readBlob };
});
