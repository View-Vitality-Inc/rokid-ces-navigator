<script def>
{
  "navigationBarTitleText": "Device check",
  "description": "Runs CES Navigator device checks on the glasses. Use when the wearer asks to run the device check, probe the glasses, or open CES Navigator checks. Accepts an optional note.",
  "schema": {
    "data": {
      "type": "object",
      "properties": {
        "note": { "type": "string", "description": "Optional note passed by the assistant when opening this page." }
      }
    }
  }
}
</script>

<script setup>
import { LanguageModel } from 'language-model';
import {
  ONE_MB,
  TEST_IMAGE_DATA_URL,
  readInkVersion,
  describeQuery,
  makePayload,
  makeBytes,
  bytesMatch,
  keyCode,
  isConfirm,
  isBack,
} from '../../lib/device-check.js';
import { persistCheck } from '../../lib/session.js';

const LS_KEY = 'ces-check-1mb';
const OPFS_NAME = 'ces-check-1mb.bin';

export default {
  data: {
    title: 'DEVICE CHECK',
    hint: 'Click to run camera and model',
    inkLine: 'ink: waiting',
    voiceLine: 'voice: waiting',
    modelLine: 'model: click to run',
    cameraLine: 'camera: click to run',
    storageLine: 'storage: waiting',
    opfsLine: 'opfs: waiting',
    busy: false,
  },

  onLoad(query) {
    const ink = readInkVersion(typeof navigator !== 'undefined' ? navigator : null);
    const voice = describeQuery(query);
    this._ink = ink;
    this._voice = voice;
    this.setData({
      inkLine: 'ink: ' + (ink || 'missing'),
      voiceLine: 'voice: ' + voice.summary,
    });
    console.log('[ces-check] ink', ink || 'missing');
    console.log('[ces-check] voice', voice.summary);
    this.runStorageChecks();
  },

  onKeyDown(event) {
    const code = keyCode(event);
    if (isConfirm(code)) this.runInteractiveChecks();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    if (isConfirm(code) || isBack(code)) event.preventDefault();
  },

  onTap() {
    this.runInteractiveChecks();
  },

  onUnload() {
    this.releaseCamera();
  },

  async runStorageChecks() {
    const local = this.probeLocalStorage();
    const opfs = await this.probeOpfs();
    this.setData({
      storageLine: 'localStorage: ' + local,
      opfsLine: 'opfs: ' + opfs,
    });
    console.log('[ces-check] localStorage', local);
    console.log('[ces-check] opfs', opfs);
    this.remember();
  },

  probeLocalStorage() {
    try {
      const payload = makePayload(ONE_MB);
      localStorage.setItem(LS_KEY, payload);
      const read = localStorage.getItem(LS_KEY);
      localStorage.removeItem(LS_KEY);
      if (read === payload && read.length === ONE_MB) {
        return 'ok 1 MB';
      }
      return 'mismatch len ' + (read ? read.length : 0);
    } catch (err) {
      return 'fail ' + (err && err.message ? err.message : String(err));
    }
  },

  async probeOpfs() {
    try {
      if (!navigator.storage || !navigator.storage.getDirectory) {
        return 'unavailable';
      }
      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle(OPFS_NAME, { create: true });
      const writer = await handle.createWritable();
      const written = makeBytes(ONE_MB);
      await writer.write(written);
      await writer.close();
      const snapshot = await handle.getFile();
      const buffer = await snapshot.arrayBuffer();
      const read = new Uint8Array(buffer);
      await root.removeEntry(OPFS_NAME);
      if (bytesMatch(written, read)) return 'ok 1 MB';
      return 'mismatch len ' + read.length;
    } catch (err) {
      const name = err && err.name ? err.name : '';
      return 'fail ' + name + ' ' + (err && err.message ? err.message : String(err));
    }
  },

  async runInteractiveChecks() {
    if (this.data.busy) return;
    this.setData({
      busy: true,
      hint: 'Running camera and model',
      cameraLine: 'camera: running',
      modelLine: 'model: running',
    });
    const camera = await this.probeCamera();
    this.setData({ cameraLine: 'camera: ' + camera.summary });
    console.log('[ces-check] camera', camera.summary);
    const model = await this.probeModel(camera.dataUrl || TEST_IMAGE_DATA_URL);
    this.setData({
      busy: false,
      hint: 'Click to run camera and model',
      modelLine: 'model: ' + model,
    });
    console.log('[ces-check] model', model);
    this.remember();
  },

  async probeCamera() {
    const started = Date.now();
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error('no video track');
      const capture = new ImageCapture(track);
      const blob = await capture.takePhoto({
        mode: 'telephoto',
        quality: 'normal',
        enableSystemPreview: false,
      });
      const ms = Date.now() - started;
      let dataUrl = '';
      try {
        dataUrl = await blobToDataUrl(blob);
      } catch (err) {
        dataUrl = '';
      }
      return {
        summary: 'ok ' + ms + ' ms ' + (blob && blob.size ? blob.size + ' B' : 'no size'),
        dataUrl: dataUrl,
      };
    } catch (err) {
      const ms = Date.now() - started;
      return {
        summary: 'fail ' + ms + ' ms ' + (err && err.message ? err.message : String(err)),
        dataUrl: '',
      };
    } finally {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      this._stream = null;
    }
  },

  async probeModel(imageUrl) {
    let session = null;
    try {
      const availability = await LanguageModel.availability();
      if (availability !== 'available') return 'unavailable';
      session = await LanguageModel.create({
        initialPrompts: [
          {
            role: 'system',
            content: 'Reply with one short sentence describing the image.',
          },
        ],
      });
      const text = await session.prompt([
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Describe this image in one sentence.' },
            { type: 'image_url', image_url: { url: imageUrl } },
          ],
        },
      ]);
      const clipped = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      return clipped ? 'ok ' + clipped : 'empty';
    } catch (err) {
      return 'fail ' + (err && err.message ? err.message : String(err));
    } finally {
      if (session && session.destroy) session.destroy();
    }
  },

  releaseCamera() {
    if (this._stream) {
      this._stream.getTracks().forEach((track) => track.stop());
      this._stream = null;
    }
  },

  remember() {
    const app = getApp();
    if (app && app.globalData) {
      persistCheck(app.globalData, {
        ink: this.data.inkLine,
        voice: this.data.voiceLine,
        model: this.data.modelLine,
        camera: this.data.cameraLine,
        localStorage: this.data.storageLine,
        opfs: this.data.opfsLine,
      });
    }
  },
};

async function blobToDataUrl(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const mime = blob.type || 'image/jpeg';
  return 'data:' + mime + ';base64,' + btoa(binary);
}
</script>

<page>
  <scroll-view class="page" scroll-y="true" bindtap="onTap">
    <text class="title">{{title}}</text>
    <text class="line">{{inkLine}}</text>
    <text class="line">{{voiceLine}}</text>
    <text class="line">{{cameraLine}}</text>
    <text class="line">{{modelLine}}</text>
    <text class="line">{{storageLine}}</text>
    <text class="line">{{opfsLine}}</text>
    <text class="hint">{{hint}}</text>
  </scroll-view>
</page>

<style>
.page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 8px;
  background-color: #000000;
}
.title {
  font-size: 18px;
  font-weight: 700;
  color: #40ff5e;
  margin-bottom: 8px;
}
.line {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
  margin-bottom: 4px;
}
.hint {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
</style>
