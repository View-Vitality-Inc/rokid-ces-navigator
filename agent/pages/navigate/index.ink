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
      }
    }
  }
}
</script>

<script setup>
import wx from 'wx';
import { ensureSession, ensureHall, persistHere, persistTarget } from '../../lib/session.js';
import { planTripAsync, hudFromStep, spokenStep, snapshotHere } from '../../lib/trip.js';
import { speakOnce } from '../../lib/speech.js';
import { drawMiniMap } from '../../lib/map-draw.js';
import { keyCode, isAdvance, isRetreat, pickerDelta, createGestureGate } from '../../lib/keys.js';
import { shortName } from '../../lib/navcore.js';
import {
  DEMO_DESTINATIONS,
  DEMO_ORIGINS,
  queryField,
  pickRows,
  moveIndex,
} from '../../lib/page-args.js';
import { createPageListener, spokenQuery } from '../../lib/listen.js';

export default {
  data: {
    verb: 'NAVIGATE',
    hero: 'Loading',
    detail: '',
    next: '',
    progress: '',
    hint: 'Click for next',
    error: '',
    picking: false,
    picks: [],
    typed: '',
    placeholder: 'Booth or brand',
  },

  async onLoad(query) {
    this._query = query || {};
    this._spokenFor = -1;
    this._mode = 'route';
    this._picks = [];
    this._selected = 0;
    this._destination = '';
    this._routing = false;
    this._gate = createGestureGate(350);
    this.prepareListen();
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
    if (this._listen) this._listen.abort();
  },

  onVoiceWakeup(event) {
    if (event && event.preventDefault) event.preventDefault();
    this.startListen();
  },

  prepareListen() {
    this._listen = createPageListener({
      onFinal: (text) => this.onSpoken(text),
      onError: (event) => console.log('[ces-nav] speech', event && event.error, event && event.message),
    });
  },

  startListen() {
    if (!this._listen) this.prepareListen();
    const started = this._listen.start();
    if (!started.ok) console.log('[ces-nav] speech', started.error);
  },

  async onSpoken(text) {
    const phrase = spokenQuery(text);
    if (!phrase || !this._state) return;
    if (this._mode !== 'pick-dest' && this._mode !== 'pick-from') return;
    this.setData({ typed: phrase });
    await this.confirmPick();
  },

  onKeyDown(event) {
    this.handleKey(event);
  },

  handleKey(event) {
    const code = keyCode(event);
    if (this._mode === 'pick-dest' || this._mode === 'pick-from') {
      const delta = pickerDelta(code);
      if (delta) {
        if (this._gate.allowMove()) this.movePick(delta);
        return;
      }
      if (code === 'Enter') {
        if (this._mode === 'pick-dest') this.startListen();
        this.confirmPick();
      }
      else if (isRetreat(code)) this.retreatPick();
      return;
    }
    if (code === 'Enter' || code === 'ArrowDown') this.advance();
    else if (isRetreat(code)) this.retreat();
  },

  onKeyUp(event) {
    const code = keyCode(event);
    if (this._mode === 'pick-dest' || this._mode === 'pick-from') {
      const delta = pickerDelta(code);
      if (delta && this._gate.allowMove()) this.movePick(delta);
    }
    if (isAdvance(code) || isRetreat(code) || pickerDelta(code)) {
      event.preventDefault();
    }
  },

  onTap() {
    if (this._mode === 'pick-dest' || this._mode === 'pick-from') {
      if (this._mode === 'pick-dest') this.startListen();
      this.confirmPick();
    } else this.advance();
  },

  handleInput(event) {
    const typed = event && event.detail ? String(event.detail.value || '') : '';
    this.setData({ typed });
  },

  async startTrip(query) {
    const destination = queryField(query, 'destination');
    const from = queryField(query, 'from');
    this._destination = destination;
    this._from = from;
    if (!destination) {
      this.showDestPicker();
      return;
    }
    await this.runPlan({ destination, from });
  },

  showDestPicker() {
    this._mode = 'pick-dest';
    this._picks = DEMO_DESTINATIONS.slice();
    this._selected = 0;
    this.setData({
      verb: 'NAVIGATE',
      hero: 'Pick a booth',
      detail: 'Swipe to choose, or type a brand.',
      next: '',
      progress: '',
      hint: 'Click to go',
      error: '',
      picking: true,
      picks: pickRows(this._picks, 0),
      typed: '',
      placeholder: 'Booth or brand',
    });
    this.redrawMap();
  },

  showFromPicker(destination) {
    this._mode = 'pick-from';
    this._destination = destination;
    this._picks = DEMO_ORIGINS.slice();
    this._selected = 0;
    this.setData({
      verb: 'NAVIGATE',
      hero: 'Where are you?',
      detail: 'Going to ' + destination + '. Pick a start booth.',
      next: '',
      progress: '',
      hint: 'Click to start',
      error: '',
      picking: true,
      picks: pickRows(this._picks, 0),
      typed: '',
      placeholder: 'Where you are',
    });
    this.redrawMap();
  },

  movePick(delta) {
    if (!this._picks.length) return;
    this._selected = moveIndex(this._selected, delta, this._picks.length);
    this.setData({ picks: pickRows(this._picks, this._selected) });
  },

  retreatPick() {
    if (this._mode === 'pick-from') this.showDestPicker();
  },

  async confirmPick() {
    if (this._routing) return;
    if (!this._gate.allowConfirm()) return;
    const typed = String(this.data.typed || '').trim();
    const choice = typed || this._picks[this._selected];
    if (!choice) return;
    this._routing = true;
    try {
      if (this._mode === 'pick-dest') {
        this._destination = choice;
        const destGuess = this._state.nav.locateByName(choice, this._state.here && this._state.here.hall);
        if (destGuess) await ensureHall(this._state, destGuess.hall);
        const here = this._state && this._state.here;
        if (here && (here.name || here.booth)) {
          await this.runPlan({ destination: choice, from: here.name || here.booth });
          return;
        }
        this.showFromPicker(choice);
        return;
      }
      if (this._mode === 'pick-from') {
        this.setData({
          hint: 'Routing',
          detail: 'From ' + choice + ' to ' + this._destination + '.',
        });
        await this.runPlan({ destination: this._destination, from: choice });
      }
    } catch (err) {
      console.log('[ces-nav] confirm fail', err && err.message);
      this.showError('Could not start that route.');
    } finally {
      this._routing = false;
    }
  },

  async runPlan(query) {
    const state = this._state;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const destGuess = state.nav.locateByName(query.destination, state.here && state.here.hall);
    if (destGuess) await ensureHall(state, destGuess.hall);
    const fromName = query.from || (state.here && (state.here.name || state.here.booth));
    if (fromName) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const fromGuess = state.nav.locateByName(String(fromName), destGuess && destGuess.hall);
      if (fromGuess) await ensureHall(state, fromGuess.hall);
    } else if (state.here && state.here.hall) {
      await ensureHall(state, state.here.hall);
    }

    const plan = await planTripAsync(state.nav, state.manifest, query, state.here);
    this._plan = plan;
    persistTarget(state, plan.target || plan.dest || null);

    if (plan.status === 'need-from') {
      this.showFromPicker(query.destination);
      return;
    }

    if (plan.status !== 'route') {
      this._mode = 'route';
      this.setData({
        verb: plan.status === 'cross-hall' ? 'OTHER HALL' : 'NAVIGATE',
        hero: plan.dest ? shortName(plan.dest.name) : 'No route',
        detail: plan.message,
        next: '',
        progress: '',
        hint: plan.status === 'error' ? 'Say another booth' : 'Then say where you are',
        error: plan.status === 'error' ? plan.message : '',
        picking: false,
        picks: [],
      });
      if (plan.status === 'cross-hall' || plan.status === 'error') {
        await speakOnce(plan.status === 'cross-hall' ? 'Head to that hall first.' : 'No match. Say another booth.');
      }
      this.redrawMap();
      return;
    }

    this._mode = 'route';
    persistHere(state, snapshotHere(plan.origin));
    state.route = plan.route;
    state.stepIndex = 0;
    this.setData({ picking: false, picks: [], typed: '' });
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
      verb: hud.progress ? hud.verb + '  ' + hud.progress : hud.verb,
      hero: hud.hero,
      detail: hud.detail,
      next: hud.next ? 'Next: ' + hud.next : '',
      progress: '',
      hint: step.kind === 'arrive' ? 'Arrived' : 'Click for next',
      error: '',
      picking: false,
    });
    try {
      this.redrawMap();
    } catch (err) {
      console.log('[ces-nav] map fail', err && err.message);
    }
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
    if (!this._gate.allowConfirm()) return;
    const plan = this._plan;
    if (!plan || plan.status !== 'route') return;
    if (plan.stepIndex >= plan.steps.length - 1) return;
    this.showStep(plan.stepIndex + 1);
  },

  retreat() {
    if (!this._gate.allowConfirm()) return;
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
      ctx.strokeStyle = 'rgba(64,255,94,0.40)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 139, 139);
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
      picking: false,
      picks: [],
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
      <view ink:if="{{picking}}" class="picks">
        <view ink:for="{{picks}}" ink:for-item="pick" ink:key="label" class="pick {{pick.on ? 'on' : ''}}">
          <text>{{pick.label}}</text>
        </view>
        <input class="typed" value="{{typed}}" placeholder="{{placeholder}}" maxLength="40" bindinput="handleInput" />
      </view>
      <text ink:if="{{!picking}}" class="next">{{next}}</text>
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
.picks {
  display: flex;
  flex-direction: column;
  margin-top: 4px;
}
.pick {
  font-size: 15px;
  color: rgba(64,255,94,0.60);
}
.pick.on {
  color: #40ff5e;
}
.typed {
  font-size: 15px;
  color: #40ff5e;
  margin-top: 4px;
}
</style>
