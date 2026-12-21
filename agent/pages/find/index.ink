<script def>
{
  "navigationBarTitleText": "Find",
  "description": "Searches CES exhibitors by company or brand name and shows booth number and hall.",
  "schema": {
    "data": {
      "type": "object",
      "properties": {
        "query": { "type": "string", "description": "Company, brand, or booth number to search for." }
      }
    }
  }
}
</script>

<script setup>
import wx from 'wx';
import { ensureSession, persistTarget } from '../../lib/session.js';
import { findRows } from '../../lib/find.js';
import { speakOnce } from '../../lib/speech.js';
import { keyCode, isAdvance, isRetreat, pickerDelta, createGestureGate } from '../../lib/keys.js';
import { DEMO_SEARCHES, queryField, pickRows, moveIndex, navigateUrl } from '../../lib/page-args.js';
import { createPageListener, spokenQuery } from '../../lib/listen.js';

export default {
  data: {
    title: 'FIND',
    status: 'Searching',
    rows: [],
    picks: [],
    selectedLabel: '',
    hint: 'Swipe to choose, click to navigate',
    typed: '',
    picking: false,
  },

  async onLoad(query) {
    this._rows = [];
    this._selected = 0;
    this._picking = false;
    this._gate = createGestureGate(350);
    this.prepareListen();
    try {
      const app = getApp();
      this._state = await ensureSession(app);
      const q = queryField(query, 'query');
      if (!q) {
        this.showSearchPicker();
        return;
      }
      await this.runSearch(q);
    } catch (err) {
      this.setData({ status: 'Could not load booth data.', rows: [], hint: '' });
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
      onError: (event) => console.log('[ces-find] speech', event && event.error, event && event.message),
    });
  },

  startListen() {
    if (!this._listen) this.prepareListen();
    const started = this._listen.start();
    if (!started.ok) console.log('[ces-find] speech', started.error);
  },

  async onSpoken(text) {
    const query = spokenQuery(text);
    if (!query || !this._state) return;
    await this.runSearch(query);
  },

  handleInput(event) {
    const typed = event && event.detail ? String(event.detail.value || '') : '';
    this.setData({ typed });
  },

  showSearchPicker() {
    this._picking = true;
    this._rows = [];
    this._selected = 0;
    this.setData({
      status: 'Pick a search, or type a name.',
      rows: [],
      picks: pickRows(DEMO_SEARCHES, 0),
      selectedLabel: 'Selected: ' + DEMO_SEARCHES[0],
      hint: 'Swipe to choose, click to search',
      typed: '',
      picking: true,
    });
  },

  async runSearch(query) {
    this._picking = false;
    const result = findRows(this._state.nav, this._state.manifest, query, this._state.here);
    this._rows = result.rows.map((row, index) => Object.assign({}, row, { on: index === 0 }));
    this._selected = 0;
    this.setData({
      status: result.message,
      rows: this._rows,
      picks: [],
      selectedLabel: result.rows[0] ? 'Selected: ' + result.rows[0].label : '',
      hint: result.rows.length ? 'Swipe to choose, click to navigate' : 'Say another name',
      picking: false,
      typed: '',
    });
    if (result.rows.length) {
      await speakOnce(result.rows.length + ' matches. Top one, ' + result.rows[0].name + '.');
    } else {
      await speakOnce('No match. Say another name.');
    }
  },

  move(delta) {
    if (this._picking) {
      this._selected = moveIndex(this._selected, delta, DEMO_SEARCHES.length);
      this.setData({
        picks: pickRows(DEMO_SEARCHES, this._selected),
        selectedLabel: 'Selected: ' + DEMO_SEARCHES[this._selected],
      });
      return;
    }
    if (!this._rows.length) return;
    this._selected = moveIndex(this._selected, delta, this._rows.length);
    this._rows = this._rows.map((row, index) => Object.assign({}, row, { on: index === this._selected }));
    this.setData({
      rows: this._rows,
      selectedLabel: 'Selected: ' + this._rows[this._selected].label,
    });
  },

  async confirm() {
    if (!this._gate.allowConfirm()) return;
    const typed = String(this.data.typed || '').trim();
    if (this._picking) {
      await this.runSearch(typed || DEMO_SEARCHES[this._selected]);
      return;
    }
    this.openSelected();
  },

  openSelected() {
    const row = this._rows[this._selected];
    if (!row) return;
    persistTarget(this._state, {
      name: row.fullName,
      booth: row.booth,
      hall: row.hall,
    });
    const from = this._state.here && (this._state.here.name || this._state.here.booth);
    wx.navigateTo({
      url: navigateUrl(row.fullName, from),
    });
  },
};
</script>

<page>
  <scroll-view class="page" scroll-y="true">
    <text class="title">{{title}}</text>
    <text class="status">{{status}}</text>
    <view ink:if="{{picking}}" class="picks">
      <view ink:for="{{picks}}" ink:for-item="pick" ink:key="label" class="row {{pick.on ? 'on' : ''}}">
        <text class="name">{{pick.label}}</text>
      </view>
      <input class="typed" value="{{typed}}" placeholder="Company or booth" maxLength="40" bindinput="handleInput" />
    </view>
    <view ink:for="{{rows}}" ink:for-item="row" ink:key="label" class="row {{row.on ? 'on' : ''}}">
      <text class="name">{{row.name}}</text>
      <text class="meta">{{row.hallName}}  {{row.booth}}</text>
      <text class="meta">{{row.distance}}</text>
    </view>
    <text class="selected">{{selectedLabel}}</text>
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
  font-size: 15px;
  font-weight: 600;
  color: rgba(64,255,94,0.60);
}
.status {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 6px;
}
.row {
  display: flex;
  flex-direction: column;
  margin-top: 8px;
  padding: 4px;
  border-width: 2px;
  border-style: solid;
  border-color: rgba(64,255,94,0.60);
  border-radius: 12px;
}
.row.on {
  background-color: rgba(64,255,94,0.08);
  border-color: #40ff5e;
}
.name {
  font-size: 18px;
  font-weight: 700;
  color: #40ff5e;
}
.meta {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
}
.typed {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
.selected {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 8px;
}
.hint {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
  margin-top: 6px;
}
.picks {
  display: flex;
  flex-direction: column;
}
</style>
