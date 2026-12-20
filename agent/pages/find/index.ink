<script def>
{
  "navigationBarTitleText": "Find",
  "description": "Searches CES exhibitors by company or brand name and shows booth number and hall.",
  "schema": {
    "data": {
      "type": "object",
      "properties": {
        "query": { "type": "string", "description": "Company, brand, or booth number to search for." }
      },
      "required": ["query"]
    }
  }
}
</script>

<script setup>
import wx from 'wx';
import { ensureSession, persistTarget } from '../../lib/session.js';
import { findRows } from '../../lib/find.js';
import { speakOnce } from '../../lib/speech.js';
import { keyCode, isAdvance, isRetreat } from '../../lib/keys.js';

export default {
  data: {
    title: 'FIND',
    status: 'Searching',
    rows: [],
    selectedLabel: '',
    hint: 'Swipe to choose, click to navigate',
  },

  async onLoad(query) {
    this._rows = [];
    this._selected = 0;
    try {
      const app = getApp();
      this._state = await ensureSession(app);
      const result = findRows(this._state.nav, this._state.manifest, query && query.query, this._state.here);
      this._rows = result.rows;
      this._selected = 0;
      this.setData({
        status: result.message,
        rows: result.rows,
        selectedLabel: result.rows[0] ? 'Selected: ' + result.rows[0].label : '',
        hint: result.rows.length ? 'Swipe to choose, click to navigate' : 'Say another name',
      });
      if (result.rows.length) {
        await speakOnce(result.rows.length + ' matches. Top one, ' + result.rows[0].name + '.');
      } else {
        await speakOnce('No match. Say another name.');
      }
    } catch (err) {
      this.setData({ status: 'Could not load booth data.', rows: [], hint: '' });
    }
  },

  onKeyDown(event) {
    const code = keyCode(event);
    if (code === 'ArrowDown') this.move(1);
    else if (code === 'ArrowUp') this.move(-1);
    else if (isAdvance(code)) this.openSelected();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    if (isAdvance(code) || isRetreat(code)) event.preventDefault();
  },

  onTap() {
    this.openSelected();
  },

  move(delta) {
    if (!this._rows.length) return;
    this._selected = Math.max(0, Math.min(this._selected + delta, this._rows.length - 1));
    this.setData({ selectedLabel: 'Selected: ' + this._rows[this._selected].label });
  },

  openSelected() {
    const row = this._rows[this._selected];
    if (!row) return;
    persistTarget(this._state, {
      name: row.fullName,
      booth: row.booth,
      hall: row.hall,
    });
    wx.navigateTo({
      url: '/pages/navigate/index?destination=' + encodeURIComponent(row.fullName),
    });
  },
};
</script>

<page>
  <scroll-view class="page" scroll-y="true">
    <text class="title">{{title}}</text>
    <text class="status">{{status}}</text>
    <view ink:for="{{rows}}" ink:for-item="row" class="row">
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
.name {
  font-size: 18px;
  font-weight: 700;
  color: #40ff5e;
}
.meta {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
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
</style>
