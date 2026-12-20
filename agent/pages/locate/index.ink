<script def>
{
  "navigationBarTitleText": "Locate",
  "description": "Works out where the wearer is standing on the CES show floor from a brand they say, or from the booth sign they are looking at after the camera check.",
  "schema": {
    "data": {
      "type": "object",
      "properties": {
        "brand": { "type": "string", "description": "Brand or booth the wearer says they are at. When present, do not use the camera." }
      }
    }
  }
}
</script>

<script setup>
import wx from 'wx';
import { LanguageModel } from 'language-model';
import { ensureSession, ensureHall, persistHere, cameraCheckPassed } from '../../lib/session.js';
import { resolveBrand, parseSignJson, matchSign, hereMessage } from '../../lib/locate.js';
import { snapshotHere } from '../../lib/trip.js';
import { speakOnce } from '../../lib/speech.js';
import { keyCode, isAdvance, isRetreat } from '../../lib/keys.js';
import { shortName } from '../../lib/navcore.js';

export default {
  data: {
    title: 'LOCATE',
    status: 'Say the brand',
    detail: '',
    choices: [],
    selected: 0,
    selectedLabel: '',
    hint: 'Click to confirm',
  },

  async onLoad(query) {
    this._choices = [];
    this._match = null;
    try {
      const app = getApp();
      this._state = await ensureSession(app);
      const brand = query && query.brand ? String(query.brand).trim() : '';
      this._queryBrand = brand;
      if (brand) {
        await this.locateByBrand(brand);
        return;
      }
      if (cameraCheckPassed(this._state)) {
        this.setData({
          status: 'Camera ready',
          detail: 'Click to read the sign, or say the brand.',
          hint: 'Click to capture',
        });
        return;
      }
      this.setData({
        status: 'Say the brand',
        detail: 'Camera locate waits for the device check.',
        hint: '',
      });
    } catch (err) {
      this.setData({ status: 'Unavailable', detail: 'Could not load booth data.', hint: '' });
    }
  },

  onKeyDown(event) {
    const code = keyCode(event);
    if (code === 'ArrowDown') this.move(1);
    else if (code === 'ArrowUp') this.move(-1);
    else if (isAdvance(code)) this.confirm();
    else if (isRetreat(code) && code === 'Backspace') this.cancelChoices();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    if (isAdvance(code) || isRetreat(code)) event.preventDefault();
  },

  onTap() {
    this.confirm();
  },

  async locateByBrand(brand) {
    const hallHint = this._state.here && this._state.here.hall;
    const result = resolveBrand(this._state.nav, brand, hallHint);
    await this.applyResult(result);
  },

  async applyResult(result) {
    if (result.status === 'matched') {
      await this.acceptMatch(result.match);
      return;
    }
    if (result.status === 'choices') {
      this._choices = result.choices;
      this.setData({
        status: 'Did you mean',
        detail: result.message,
        choices: result.choices.map((choice, index) => ({
          label: labelChoice(choice),
          on: index === 0,
        })),
        selected: 0,
        selectedLabel: 'Selected: ' + labelChoice(result.choices[0]),
        hint: 'Swipe to choose, click to confirm',
      });
      await speakOnce('Which booth are you at?');
      return;
    }
    this.setData({
      status: 'No match',
      detail: result.message,
      choices: [],
      hint: 'Say the brand',
    });
    await speakOnce('Say the brand name.');
  },

  move(delta) {
    if (!this._choices.length) return;
    const next = Math.max(0, Math.min(this.data.selected + delta, this._choices.length - 1));
    this.setData({
      selected: next,
      selectedLabel: 'Selected: ' + labelChoice(this._choices[next]),
    });
  },

  async confirm() {
    if (this._choices.length) {
      await this.acceptMatch(this._choices[this.data.selected]);
      return;
    }
    if (!this._match && cameraCheckPassed(this._state) && !this._queryBrand) {
      await this.locateByCamera();
    }
  },

  cancelChoices() {
    this._choices = [];
    this.setData({ choices: [], status: 'Say the brand', detail: '', hint: '' });
  },

  async acceptMatch(match) {
    this._match = match;
    this._choices = [];
    if (match.hall) await ensureHall(this._state, match.hall);
    persistHere(this._state, snapshotHere(match));
    this.setData({
      status: 'You are here',
      detail: hereMessage(match),
      choices: [],
      hint: this._state.target ? 'Opening route' : 'Located',
    });
    await speakOnce('You are at ' + shortName(match.name) + '.');
    if (this._state.target && (this._state.target.name || this._state.target.booth)) {
      const dest = this._state.target.name || this._state.target.booth;
      wx.navigateTo({
        url: '/pages/navigate/index?destination=' + encodeURIComponent(dest),
      });
    }
  },

  async locateByCamera() {
    if (!cameraCheckPassed(this._state)) {
      this.setData({ status: 'Say the brand', detail: 'Camera locate waits for the device check.' });
      return;
    }
    this.setData({ status: 'Capturing', detail: 'Hold still.', hint: '' });
    let stream = null;
    const started = Date.now();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      const capture = new ImageCapture(track);
      const blob = await capture.takePhoto({
        mode: 'telephoto',
        quality: 'normal',
        enableSystemPreview: false,
      });
      this.setData({ status: 'Reading sign', detail: 'Looking at the booth.' });
      const dataUrl = await photoDataUrl(blob);
      const text = await readSign(dataUrl, started);
      const sign = parseSignJson(text);
      const hallHint = this._state.here && this._state.here.hall;
      if (hallHint) await ensureHall(this._state, hallHint);
      await this.applyResult(matchSign(this._state.nav, sign, hallHint));
    } catch (err) {
      this.setData({
        status: 'Could not read',
        detail: 'Say the brand name.',
        hint: '',
      });
      await speakOnce('Say the brand name.');
    } finally {
      if (stream) stream.getTracks().forEach((track) => track.stop());
    }
  },
};

function labelChoice(choice) {
  if (!choice) return '';
  return shortName(choice.name) + '  ' + choice.hall + '/' + choice.booth;
}

async function photoDataUrl(blob) {
  const bitmap = await createImageBitmap(blob);
  const maxSide = 1024;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new Canvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encoded = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
  const buffer = await encoded.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return 'data:image/jpeg;base64,' + btoa(binary);
}

async function readSign(dataUrl, started) {
  if (Date.now() - started > 8000) throw new Error('timeout');
  const session = await LanguageModel.create({
    initialPrompts: [
      {
        role: 'system',
        content: 'Return only JSON: {"brands":[{"text":string,"confidence":0-1}],"boothNumber":string|null}. List the largest brand names or logos visible on trade-show booth signage, biggest first. If you can read a booth number, include it.',
      },
    ],
  });
  try {
    return await session.prompt([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Read the booth sign.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ]);
  } finally {
    session.destroy();
  }
}
</script>

<page>
  <view class="page">
    <text class="title">{{title}}</text>
    <text class="status">{{status}}</text>
    <text class="detail">{{detail}}</text>
    <view ink:for="{{choices}}" ink:for-item="choice" class="choice">
      <text>{{choice.label}}</text>
    </view>
    <text class="hint">{{selectedLabel}}</text>
    <text class="hint">{{hint}}</text>
  </view>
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
  font-size: 15px;
  font-weight: 600;
  color: rgba(64,255,94,0.60);
}
.status {
  font-size: 24px;
  font-weight: 700;
  color: #40ff5e;
  margin-top: 8px;
}
.detail {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
  margin-top: 8px;
}
.choice {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
  margin-top: 6px;
  border-width: 2px;
  border-style: solid;
  border-color: rgba(64,255,94,0.20);
  padding: 4px;
}
.choice.on {
  color: #40ff5e;
  border-color: #40ff5e;
  background-color: rgba(64,255,94,0.08);
}
.hint {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
</style>
