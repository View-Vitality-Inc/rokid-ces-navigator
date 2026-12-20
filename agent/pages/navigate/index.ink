<script def>
{
  "navigationBarTitleText": "Navigate",
  "description": "Guides the wearer on foot to an exhibitor booth at CES. Use when the user asks to go to, find their way to, or get directions to a company or booth number at CES.",
  "schema": {
    "data": {
      "type": "object",
      "properties": {
        "destination": { "type": "string", "description": "Company, brand, or booth number to walk to." },
        "from": { "type": "string", "description": "Optional starting company, brand, or booth." }
      },
      "required": ["destination"]
    }
  }
}
</script>

<script setup>
import wx from 'wx';
import { ensureSession, ensureHall, persistHere, persistTarget } from '../../lib/session.js';
import { planTrip, hudFromStep, spokenStep, snapshotHere } from '../../lib/trip.js';
import { speakOnce } from '../../lib/speech.js';
import { drawMiniMap } from '../../lib/map-draw.js';
import { keyCode, isAdvance, isRetreat } from '../../lib/keys.js';
import { shortName } from '../../lib/navcore.js';

export default {
  data: {
    verb: 'NAVIGATE',
    hero: 'Loading',
    detail: '',
    next: '',
    progress: '',
    hint: 'Click for next',
    error: '',
  },

  async onLoad(query) {
    this._query = query || {};
    this._spokenFor = -1;
    try {
      const app = getApp();
      const state = await ensureSession(app);
      this._state = state;
      await this.startTrip(this._query);
    } catch (err) {
      this.showError('Could not load booth data.');
      console.log('[ces-nav] load fail', err && err.message);
    }
  },

  onReady() {
    this.redrawMap();
  },

  onUnload() {
    this._speaking = false;
  },

  onKeyDown(event) {
    const code = keyCode(event);
    if (isAdvance(code)) this.advance();
    else if (isRetreat(code)) this.retreat();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    if (isAdvance(code) || isRetreat(code)) event.preventDefault();
  },

  onTap() {
    this.advance();
  },

  async startTrip(query) {
    const state = this._state;
    const destGuess = state.nav.locateByName(query.destination, state.here && state.here.hall);
    if (destGuess) await ensureHall(state, destGuess.hall);
    const fromName = query.from || (state.here && (state.here.name || state.here.booth));
    if (fromName) {
      const fromGuess = state.nav.locateByName(String(fromName), destGuess && destGuess.hall);
      if (fromGuess) await ensureHall(state, fromGuess.hall);
    } else if (state.here && state.here.hall) {
      await ensureHall(state, state.here.hall);
    }

    const plan = planTrip(state.nav, state.manifest, query, state.here);
    this._plan = plan;
    persistTarget(state, plan.target || plan.dest || null);

    if (plan.status !== 'route') {
      this.setData({
        verb: plan.status === 'cross-hall' ? 'OTHER HALL' : 'NAVIGATE',
        hero: plan.dest ? shortName(plan.dest.name) : 'No route',
        detail: plan.message,
        next: '',
        progress: '',
        hint: plan.status === 'need-from' ? 'Say where you are' : (plan.status === 'error' ? 'Say another booth' : 'Then say where you are'),
        error: plan.status === 'error' ? plan.message : '',
      });
      if (plan.status === 'cross-hall' || plan.status === 'need-from' || plan.status === 'error') {
        await speakOnce(plan.status === 'cross-hall' ? 'Head to that hall first.' : (plan.status === 'need-from' ? 'Say where you are.' : 'No match. Say another booth.'));
      }
      return;
    }

    persistHere(state, snapshotHere(plan.origin));
    state.route = plan.route;
    state.stepIndex = 0;
    this.showStep(0);
  },

  showStep(index) {
    const plan = this._plan;
    if (!plan || plan.status !== 'route') return;
    const steps = plan.steps;
    const clamped = Math.max(0, Math.min(index, steps.length - 1));
    plan.stepIndex = clamped;
    this._state.stepIndex = clamped;
    const step = steps[clamped];
    const hud = hudFromStep(step, clamped, steps.length, steps[clamped + 1]);
    this.setData({
      verb: hud.verb,
      hero: hud.hero,
      detail: hud.detail,
      next: hud.next ? 'Next: ' + hud.next : '',
      progress: hud.progress,
      hint: step.kind === 'arrive' ? 'Arrived' : 'Click for next',
      error: '',
    });
    this.redrawMap();
    this.speakStep(clamped, step);
  },

  async speakStep(index, step) {
    if (this._spokenFor === index) return;
    this._spokenFor = index;
    this._speaking = true;
    await speakOnce(spokenStep(step));
    this._speaking = false;
  },

  advance() {
    const plan = this._plan;
    if (!plan || plan.status !== 'route') return;
    if (plan.stepIndex >= plan.steps.length - 1) return;
    this.showStep(plan.stepIndex + 1);
  },

  retreat() {
    const plan = this._plan;
    if (!plan || plan.status !== 'route') return;
    if (plan.stepIndex <= 0) return;
    this.showStep(plan.stepIndex - 1);
  },

  redrawMap() {
    const plan = this._plan;
    const ctx = wx.createCanvasContext('minimap');
    if (!ctx) return;
    if (!plan || plan.status !== 'route') {
      ctx.clearRect(0, 0, 140, 140);
      ctx.flush();
      return;
    }
    const step = plan.steps[plan.stepIndex];
    const at = step && step.at ? { x: step.at[0], y: step.at[1], hall: plan.origin.hall } : plan.origin;
    drawMiniMap(ctx, {
      hall: this._state.nav.halls[plan.origin.hall],
      here: at,
      dest: plan.dest,
      path: plan.route.path,
      steps: plan.steps,
      stepIndex: plan.stepIndex,
    });
  },

  showError(message) {
    this.setData({
      verb: 'NAVIGATE',
      hero: 'Unavailable',
      detail: message,
      next: '',
      progress: '',
      hint: '',
      error: message,
    });
  },
};
</script>

<page>
  <view class="hud">
    <canvas id="minimap" class="map" width="140" height="140"></canvas>
    <view class="copy">
      <view class="topline">
        <text class="verb">{{verb}}</text>
        <text class="progress">{{progress}}</text>
      </view>
      <text class="hero">{{hero}}</text>
      <text class="detail">{{detail}}</text>
      <text class="next">{{next}}</text>
      <text class="hint">{{hint}}</text>
    </view>
  </view>
</page>

<style>
.hud {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: row;
  padding: 8px;
  background-color: #000000;
}
.map {
  width: 140px;
  height: 140px;
  margin-right: 8px;
  border-width: 1px;
  border-style: solid;
  border-color: rgba(64,255,94,0.40);
}
.copy {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.topline {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
}
.verb {
  font-size: 15px;
  font-weight: 600;
  color: rgba(64,255,94,0.60);
}
.progress {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
}
.hero {
  font-size: 24px;
  font-weight: 700;
  color: #40ff5e;
  margin-top: 4px;
}
.detail {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
  margin-top: 4px;
}
.next {
  font-size: 15px;
  color: rgba(64,255,94,0.40);
  margin-top: 4px;
}
.hint {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 4px;
}
</style>
