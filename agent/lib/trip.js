import { shortName } from './navcore.js';

export function hallDisplayName(manifest, hallId) {
  const hall = ((manifest && manifest.halls) || []).find((item) => item.id === hallId);
  if (!hall || !hall.name) return hallId || '';
  return String(hall.name).replace(/,\s*/g, ' ');
}

export function spokenStep(step) {
  if (!step || !step.text) return '';
  return step.text;
}

export function hudFromStep(step, index, total, nextStep) {
  const kind = step && step.kind ? step.kind : '';
  let verb = 'KEEP GOING';
  if (kind === 'start') verb = 'FACE';
  else if (kind === 'turn') verb = step.side === 'left' ? 'TURN LEFT' : 'TURN RIGHT';
  else if (kind === 'arrive') verb = 'ARRIVED';
  const landmark = step && step.landmark ? '' : '';
  const hero = heroFromStep(step);
  return {
    verb,
    hero,
    detail: step && step.text ? step.text : '',
    next: nextStep && nextStep.text ? nextStep.text : '',
    progress: total ? String(index + 1) + '/' + String(total) : '',
    distanceFt: step && step.distanceFt != null ? step.distanceFt : '',
    landmark,
  };
}

function heroFromStep(step) {
  if (!step) return '';
  if (step.kind === 'arrive') {
    const match = String(step.text || '').match(/^(.+?) is on your /);
    return match ? match[1] : step.text;
  }
  if (step.kind === 'start') {
    const match = String(step.text || '').match(/^Face (.+?) and walk /);
    return match ? match[1] : step.text;
  }
  if (step.kind === 'turn' || step.kind === 'pass') {
    const match = String(step.text || '').match(/(?:at|past) (.+?)(?:, then|\.|$)/);
    return match ? match[1].replace(/\.$/, '') : step.text;
  }
  return step.text || '';
}

export function crossHallMessage(dest, manifest) {
  const name = dest && dest.name ? shortName(dest.name) : 'That booth';
  const hall = hallDisplayName(manifest, dest && dest.hall);
  const booth = dest && dest.booth ? dest.booth : '';
  return name + ' is in ' + hall + ', booth ' + booth + '. Head there, then say where am I.';
}

function prepareTrip(nav, manifest, query, here) {
  const destination = query && query.destination ? String(query.destination).trim() : '';
  if (!destination) {
    return { status: 'error', message: 'Say a booth or brand.' };
  }
  const dest = nav.locateByName(destination, here && here.hall);
  if (!dest) {
    return { status: 'error', message: 'No match for ' + destination + '.' };
  }
  if (dest.ambiguous) {
    return {
      status: 'choices',
      message: 'Did you mean ' + shortName(dest.name) + '?',
      dest,
      choices: [dest].concat(dest.alternatives || []).slice(0, 3),
    };
  }

  let origin = null;
  const fromName = query && query.from ? String(query.from).trim() : '';
  if (fromName) origin = nav.locateByName(fromName, dest.hall);
  else if (here && here.booth && here.hall) origin = here;

  if (!origin) {
    return {
      status: 'need-from',
      dest,
      target: dest,
      message: 'Say where you are, then I can guide you.',
    };
  }

  if (origin.hall !== dest.hall) {
    return {
      status: 'cross-hall',
      dest,
      origin,
      target: dest,
      message: crossHallMessage(dest, manifest),
    };
  }

  const hallMeta = nav.hallMeta && nav.hallMeta[dest.hall];
  if (hallMeta && hallMeta.routable === false) {
    return { status: 'error', dest, origin, message: 'That hall has no walk route.' };
  }

  return { dest, origin };
}

function finishTrip(prepared, route) {
  if (!route || route.error) {
    return {
      status: 'error',
      dest: prepared.dest,
      origin: prepared.origin,
      message: 'Could not route: ' + ((route && route.error) || 'unknown'),
    };
  }

  return {
    status: 'route',
    dest: prepared.dest,
    origin: prepared.origin,
    target: prepared.dest,
    route,
    steps: route.steps,
    stepIndex: 0,
  };
}

export function planTrip(nav, manifest, query, here) {
  const prepared = prepareTrip(nav, manifest, query, here);
  if (prepared.status) return prepared;
  return finishTrip(prepared, nav.route(prepared.dest.hall, prepared.origin.booth, prepared.dest.booth));
}

function yieldTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function prepareTripAsync(nav, manifest, query, here) {
  const destination = query && query.destination ? String(query.destination).trim() : '';
  if (!destination) {
    return { status: 'error', message: 'Say a booth or brand.' };
  }
  await yieldTick();
  const dest = nav.locateByName(destination, here && here.hall);
  if (!dest) {
    return { status: 'error', message: 'No match for ' + destination + '.' };
  }
  if (dest.ambiguous) {
    return {
      status: 'choices',
      message: 'Did you mean ' + shortName(dest.name) + '?',
      dest,
      choices: [dest].concat(dest.alternatives || []).slice(0, 3),
    };
  }

  let origin = null;
  const fromName = query && query.from ? String(query.from).trim() : '';
  if (fromName) {
    await yieldTick();
    origin = nav.locateByName(fromName, dest.hall);
  } else if (here && here.booth && here.hall) origin = here;

  if (!origin) {
    return {
      status: 'need-from',
      dest,
      target: dest,
      message: 'Say where you are, then I can guide you.',
    };
  }

  if (origin.hall !== dest.hall) {
    return {
      status: 'cross-hall',
      dest,
      origin,
      target: dest,
      message: crossHallMessage(dest, manifest),
    };
  }

  const hallMeta = nav.hallMeta && nav.hallMeta[dest.hall];
  if (hallMeta && hallMeta.routable === false) {
    return { status: 'error', dest, origin, message: 'That hall has no walk route.' };
  }

  return { dest, origin };
}

export async function planTripAsync(nav, manifest, query, here) {
  const prepared = await prepareTripAsync(nav, manifest, query, here);
  if (prepared.status) return prepared;
  await yieldTick();
  const route = typeof nav.routeAsync === 'function'
    ? await nav.routeAsync(prepared.dest.hall, prepared.origin.booth, prepared.dest.booth)
    : nav.route(prepared.dest.hall, prepared.origin.booth, prepared.dest.booth);
  return finishTrip(prepared, route);
}

export function snapshotHere(match) {
  if (!match) return null;
  return {
    hall: match.hall,
    booth: match.booth,
    x: match.x,
    y: match.y,
    name: match.name,
    at: Date.now(),
  };
}
