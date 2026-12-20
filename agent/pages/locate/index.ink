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
import { keyCode, isAdvance, isRetreat, pickerDelta, createGestureGate } from '../../lib/keys.js';
import { shortName } from '../../lib/navcore.js';
import { DEMO_BRANDS, queryField, pickRows, moveIndex, navigateUrl } from '../../lib/page-args.js';
import { createPageListener, spokenQuery } from '../../lib/listen.js';

export default {
  data: {
    title: 'LOCATE',
    status: 'Say the brand',
    detail: '',
    choices: [],
    selected: 0,
    selectedLabel: '',
    hint: 'Click to confirm',
    typed: '',
    picking: false,
  },

  async onLoad(query) {
    this._choices = [];
    this._match = null;
    this._picking = false;
    this._gate = createGestureGate(350);
    this.prepareListen();
    try {
      const app = getApp();
      this._state = await ensureSession(app);
      const brand = queryField(query, 'brand');
      this._queryBrand = brand;
      if (brand) {
        await this.locateByBrand(brand);
        return;
      }
      this.showBrandPicker();
    } catch (err) {
      this.setData({ status: 'Unavailable', detail: 'Could not load booth data.', hint: '' });
    }
  },

  onKeyDown(event) {
    const code = keyCode(event);
    const delta = pickerDelta(code);
    if (delta) {
      if (this._gate.allowMove()) this.move(delta);
    } else if (code === 'Enter') {
      this.startListen();
      this.confirm();
    }
    else if (isRetreat(code) && code === 'Backspace') this.cancelChoices();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    const delta = pickerDelta(code);
    if (delta && this._gate.allowMove()) this.move(delta);
    if (isAdvance(code) || isRetreat(code) || delta) {
      event.preventDefault();
    }
  },

  onTap() {
    this.startListen();
    this.confirm();
  },

  onVoiceWakeup(event) {
    if (event && event.preventDefault) event.preventDefault();
    this.startListen();
  },

  onUnload() {
    if (this._listen) this._listen.abort();
  },

  prepareListen() {
    this._listen = createPageListener({
      onFinal: (text) => this.onSpoken(text),
      onError: (event) => console.log('[ces-locate] speech', event && event.error, event && event.message),
    });
  },

  startListen() {
    if (!this._listen) this.prepareListen();
    const started = this._listen.start();
    if (!started.ok) console.log('[ces-locate] speech', started.error);
  },

  async onSpoken(text) {
    const brand = spokenQuery(text);
    if (!brand || !this._state) return;
    this._picking = false;
    this._queryBrand = brand;
    await this.locateByBrand(brand);
  },

  handleInput(event) {
    const typed = event && event.detail ? String(event.detail.value || '') : '';
    this.setData({ typed });
  },

  showBrandPicker() {
    this._picking = true;
    this._choices = DEMO_BRANDS.map((name) => ({ name, booth: '', hall: '' }));
    const cameraReady = cameraCheckPassed(this._state);
    if (cameraReady) this._choices.push({ name: 'Read the sign', camera: true });
    this.setData({
      status: 'Say the brand',
      detail: cameraReady
        ? 'Pick a brand, type one, or read the sign.'
        : 'Camera locate waits for the device check.',
      choices: this._choices.map((choice, index) => ({
        label: choice.name,
        on: index === 0,
      })),
      selected: 0,
      selectedLabel: 'Selected: ' + this._choices[0].name,
      hint: 'Swipe to choose, click to confirm',
      typed: '',
      picking: true,
    });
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
      this._picking = false;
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
        picking: false,
      });
      await speakOnce('Which booth are you at?');
      return;
    }
    this.setData({
      status: 'No match',
      detail: result.message,
      choices: [],
      hint: 'Say the brand',
      picking: false,
    });
    await speakOnce('Say the brand name.');
  },

  move(delta) {
    if (!this._choices.length) return;
    const next = moveIndex(this.data.selected, delta, this._choices.length);
    const choice = this._choices[next];
    this.setData({
      selected: next,
      selectedLabel: 'Selected: ' + (this._picking ? choice.name : labelChoice(choice)),
      choices: this._choices.map((item, index) => ({
        label: this._picking ? item.name : labelChoice(item),
        on: index === next,
      })),
    });
  },

  async confirm() {
    if (!this._gate.allowConfirm()) return;
    const typed = String(this.data.typed || '').trim();
    if (typed) {
      this._picking = false;
      this._queryBrand = typed;
      await this.locateByBrand(typed);
      return;
    }
    if (this._picking && this._choices.length) {
      const choice = this._choices[this.data.selected];
      this._picking = false;
      if (choice && choice.camera) {
        this._queryBrand = '';
        await this.locateByCamera();
        return;
      }
      const brand = choice && choice.name;
      this._queryBrand = brand;
      await this.locateByBrand(brand);
      return;
    }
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
    this._match = null;
    this.showBrandPicker();
  },

  async acceptMatch(match) {
    this._match = match;
    this._choices = [];
    this._picking = false;
    if (match.hall) await ensureHall(this._state, match.hall);
    persistHere(this._state, snapshotHere(match));
    this.setData({
      status: 'You are here',
      detail: hereMessage(match),
      choices: [],
      hint: this._state.target ? 'Opening route' : 'Located',
      picking: false,
      typed: '',
    });
    await speakOnce('You are at ' + shortName(match.name) + '.');
    if (this._state.target && (this._state.target.name || this._state.target.booth)) {
      const dest = this._state.target.name || this._state.target.booth;
      wx.navigateTo({
        url: navigateUrl(dest, match.name || match.booth),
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
    <view ink:for="{{choices}}" ink:for-item="choice" ink:key="label" class="choice {{choice.on ? 'on' : ''}}">
      <text>{{choice.label}}</text>
    </view>
    <input ink:if="{{picking}}" class="typed" value="{{typed}}" placeholder="Brand you are at" maxLength="40" bindinput="handleInput" />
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
.typed {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
.hint {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
</style>
