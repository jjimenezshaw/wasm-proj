// xhr-polyfill.js
const { spawnSync } = require('child_process');

class XMLHttpRequestPolyfill {
    constructor() {
        this.readyState = 0; // UNSENT
        this.status = 0;
        this.statusText = '';
        this.response = null;
        this.responseText = '';
        this.responseType = '';
        this.timeout = 0;
        this.withCredentials = false;
        this.headers = {};
        this.requestHeaders = {};
        this.listeners = {};
        this.method = 'GET';
        this.url = '';
        this.async = true;
    }

    open(method, url, async = true) {
        this.method = method;
        this.url = url;
        this.async = async;
        this.readyState = 1; // OPENED
        this._fireEvent('readystatechange');
    }

    setRequestHeader(header, value) {
        this.requestHeaders[header.toLowerCase()] = String(value);
    }

    addEventListener(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    }

    _fireEvent(event) {
        const evt = { type: event, target: this };
        if (typeof this[`on${event}`] === 'function') {
            this[`on${event}`](evt);
        }
        if (this.listeners[event]) {
            this.listeners[event].forEach((cb) => {
                cb(evt);
            });
        }
    }

    send(body = null) {
        let bodyBase64 = null;
        if (body) {
            if (typeof body === 'string') {
                bodyBase64 = Buffer.from(body).toString('base64');
            } else if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
                bodyBase64 = Buffer.from(body).toString('base64');
            }
        }

        const payload = {
            url: this.url,
            method: this.method,
            headers: this.requestHeaders,
            bodyBase64: bodyBase64,
        };

        // Executes network fetch in a sub-process to block the main thread synchronously
        const workerScript = `
      const http = require('http');
      const https = require('https');

      const opts = JSON.parse(process.argv[1]);
      const url = new URL(opts.url);
      const mod = url.protocol === 'https:' ? https : http;

      const reqOpts = {
        method: opts.method,
        headers: opts.headers
      };

      const req = mod.request(url, reqOpts, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const bodyBuf = Buffer.concat(chunks);
          const out = {
            status: res.statusCode,
            statusText: res.statusMessage || '',
            headers: res.headers,
            bodyBase64: bodyBuf.toString('base64')
          };
          process.stdout.write(JSON.stringify(out));
        });
      });

      req.on('error', (err) => {
        process.stdout.write(JSON.stringify({ error: err.message, status: 0 }));
      });

      if (opts.bodyBase64) {
        req.write(Buffer.from(opts.bodyBase64, 'base64'));
      }
      req.end();
    `;

        const res = spawnSync(process.execPath, ['-e', workerScript, JSON.stringify(payload)], {
            maxBuffer: 1024 * 1024 * 500, // 500 MB buffer allocation
            encoding: 'utf-8',
        });

        if (res.error || !res.stdout) {
            this.status = 0;
            this.statusText = res.error ? res.error.message : 'Network Error';
            this.readyState = 4;
            this._fireEvent('error');
            return;
        }

        try {
            const data = JSON.parse(res.stdout);
            if (data.error) {
                this.status = 0;
                this.statusText = data.error;
                this.readyState = 4;
                this._fireEvent('error');
                return;
            }

            this.status = data.status;
            this.statusText = data.statusText;
            this.headers = data.headers || {};

            const rawBuffer = Buffer.from(data.bodyBase64, 'base64');

            if (this.responseType === 'arraybuffer') {
                this.response = rawBuffer.buffer.slice(
                    rawBuffer.byteOffset,
                    rawBuffer.byteOffset + rawBuffer.byteLength,
                );
            } else {
                this.responseText = rawBuffer.toString('utf-8');
                this.response = this.responseText;
            }

            this.readyState = 4; // DONE
            this._fireEvent('readystatechange');
            this._fireEvent('load');
        } catch (e) {
            this.status = 0;
            this.statusText = `Parse Error: ${e instanceof Error ? e.message : String(e)}`;
            this.readyState = 4;
            this._fireEvent('error', e);
        }
    }

    getAllResponseHeaders() {
        let result = '';
        for (const [key, val] of Object.entries(this.headers)) {
            if (Array.isArray(val)) {
                val.forEach((v) => {
                    result += `${key}: ${v}\r\n`;
                });
            } else {
                result += `${key}: ${val}\r\n`;
            }
        }
        return result;
    }

    getResponseHeader(name) {
        const val = this.headers[name.toLowerCase()];
        if (!val) return null;
        return Array.isArray(val) ? val.join(', ') : val;
    }
}

if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    if (typeof global.XMLHttpRequest === 'undefined') {
        console.log('register XMLHttpRequestPolyfill');
        global.XMLHttpRequest = XMLHttpRequestPolyfill;
    }
}
