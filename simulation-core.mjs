const MASKS = { 1:1, 2:3, 4:15, 8:255, 16:65535, 32:0xffffffff };
const maskW = width => MASKS[width] ?? 1;
const norm = (value, width) => ((Number(value) | 0) & maskW(width)) >>> 0;
const clone = value => JSON.parse(JSON.stringify(value));
const BOOLEAN_GATES = new Set(['not','and','or','xor','nand','nor','xnor']);

function randomOutWord(width) {
  width = Math.max(1, Number(width) || 1);
  if (width >= 32) return (Math.random() * 0x100000000) >>> 0;
  return Math.floor(Math.random() * Math.pow(2, width)) >>> 0;
}

function splitInWidth(comp) {
  return comp.split?.inWidth || (comp.split?.outs || [1, 1]).reduce((a, b) => a + b, 0);
}
function mergeOutWidth(comp) {
  return comp.merge?.outWidth || (comp.merge?.ins || [1, 1]).reduce((a, b) => a + b, 0);
}

function inWidthsOf(comp, lib) {
  switch (comp.type) {
    case 'out': return [comp.width || 1];
    case 'not': case 'led': return [1];
    case 'speaker': return [4, 8];
    case 'and': case 'or': case 'xor': case 'nand': case 'nor': case 'xnor': return [1, 1];
    case '7seg': return [1, 1, 1, 1, 1, 1, 1];
    case 'split': return [splitInWidth(comp)];
    case 'merge': return (comp.merge?.ins || [1, 1]).slice();
    case 'rom': return [comp.rom?.addrWidth || 8];
    case 'chip': return lib[comp.chipId]?.inputs?.map(pin => pin.width || 1) || [];
    default: return [];
  }
}
function outWidthsOf(comp, lib) {
  switch (comp.type) {
    case 'in': case 'button': return [comp.width || 1];
    case 'clock': return [1];
    case 'not': case 'and': case 'or': case 'xor': case 'nand': case 'nor': case 'xnor': return [1];
    case 'split': return (comp.split?.outs || [1, 1]).slice();
    case 'merge': return [mergeOutWidth(comp)];
    case 'rom': return [comp.rom?.outWidth || 16];
    case 'chip': return lib[comp.chipId]?.outputs?.map(pin => pin.width || 1) || [];
    default: return [];
  }
}

function compShape(comp) {
  return {
    id:comp.id, type:comp.type, width:comp.width, chipId:comp.chipId,
    split:comp.split, merge:comp.merge, rom:comp.rom,
  };
}
function netShape(comps, wires) {
  return {
    comps:comps.map(compShape),
    wires:wires.map(wire => [wire.from.comp, wire.from.pin, wire.to.comp, wire.to.pin]),
  };
}
function libraryShape(lib) {
  return Object.keys(lib || {}).sort().map(id => {
    const def = lib[id];
    return [id, def.inputs, def.outputs, def.inOrder, def.outOrder,
      netShape(def.internal?.components || [], def.internal?.wires || [])];
  });
}

// Traverse iteratively so large circuits do not depend on the JS stack limit.
function feedbackGroups(outgoing, inputs, phase) {
  const visited = new Uint8Array(phase.length);
  const finished = [];
  for (let start = 0; start < phase.length; start++) {
    if (phase[start] || visited[start]) continue;
    const stack = [[start, 0]];
    visited[start] = 1;
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const edges = outgoing[frame[0]];
      if (frame[1] === edges.length) {
        finished.push(frame[0]);
        stack.pop();
        continue;
      }
      const {to} = edges[frame[1]++];
      if (phase[to] || visited[to]) continue;
      visited[to] = 1;
      stack.push([to, 0]);
    }
  }
  visited.fill(0);
  const groups = [];
  for (let i = finished.length - 1; i >= 0; i--) {
    const start = finished[i];
    if (visited[start]) continue;
    const group = [start];
    visited[start] = 1;
    for (let j = 0; j < group.length; j++) {
      for (const {from} of inputs[group[j]]) {
        if (phase[from] || visited[from]) continue;
        visited[from] = 1;
        group.push(from);
      }
    }
    groups.push(group.sort((a, b) => a - b));
  }
  return groups;
}

export class TickSimulator {
  constructor() {
    this.lib = {};
    this.net = { components:[], wires:[] };
    this.shapeKey = '';
    this.tick = 0;
    this.tickPeriod = 50;
    this.unlimitedTicks = false;
    this.paused = true;
    this.active = false;
    this.simDepth = 0;
    this.plans = new WeakMap();
    this.pendingDisplays = new Set();
    this.pendingDisplayOutputs = null;
    this.inTick = false;
    this.feedbackTables = new Map();
    this.transitionTables = new Map();
    this.displayCacheBytes = 0;
    this.feedbackMs = 0;
    this.feedbackPassesSkipped = 0;
    this.feedbackStableSkips = 0;
    this.feedbackPasses = 0;
    this.feedbackRestarts = 0;
    this.feedbackTableHits = 0;
    this.transitionTableHits = 0;
    this.hottestFeedback = null;
    this.feedbackDepth = 0;
    this.displayCacheHits = 0;
  }

  configure(config) {
    this.flushDisplays();
    const nextLib = clone(config.lib || {});
    const nextComps = clone(config.comps || []);
    const nextWires = clone(config.wires || []);
    const nextShapeKey = JSON.stringify([netShape(nextComps, nextWires), libraryShape(nextLib)]);
    const sameShape = this.shapeKey === nextShapeKey && this.net.components.length === nextComps.length;

    if (sameShape) {
      const byId = new Map(this.net.components.map(comp => [comp.id, comp]));
      for (const source of nextComps) {
        const comp = byId.get(source.id);
        if (!comp) continue;
        if (source.type === 'in' || source.type === 'button') comp.value = source.value || 0;
        if (source.type === 'clock') comp.period = source.period || 1;
      }
      this.lib = nextLib;
      this.syncNestedButtonValues(this.net);
      this.simulateNet(this.net);
    } else {
      const oldNet = this.net;
      this.lib = nextLib;
      this.net = { components:nextComps, wires:nextWires };
      this.displayCacheBytes = 0;
      this.feedbackTables.clear();
      this.transitionTables.clear();
      this.prepareNet(this.net, 0, true);
      this.restoreRuntime(oldNet, this.net);
      this.shapeKey = nextShapeKey;
      this.simulateNet(this.net);
    }

    this.tick = Number.isFinite(config.tick) ? Math.max(this.tick, config.tick) : this.tick;
    this.tickPeriod = Math.max(1, Math.min(5000, Number(config.tickPeriod) || 50));
    this.unlimitedTicks = config.unlimitedTicks === true;
    this.paused = !!config.paused;
    this.active = !!config.active;
    this.includeNested = !!config.includeNested;
    this.buildSnapshot();
  }

  syncNestedButtonValues(net) {
    const visit = (target, definitions, depth = 0) => {
      if (depth >= 20) return false;
      let changed = false;
      const byId = new Map((definitions || []).map(comp => [comp.id, comp]));
      for (const comp of target?.components || []) {
        const source = byId.get(comp.id);
        if (source?.type === 'button' && comp.type === 'button' && comp.value !== (source.value || 0)) {
          comp.value = source.value || 0;
          changed = true;
        }
        if (comp.type !== 'chip' || !comp._internal) continue;
        if (visit(comp._internal, this.lib[comp.chipId]?.internal?.components, depth + 1)) {
          comp._evaluated = false;
          comp._chipOutputsValid = false;
          changed = true;
        }
      }
      return changed;
    };
    for (const comp of net?.components || []) {
      if (comp.type === 'chip' && comp._internal) {
        const def = this.lib[comp.chipId];
        if (def?.internal && visit(comp._internal, def.internal.components)) {
          comp._evaluated = false;
          comp._chipOutputsValid = false;
        }
      }
    }
  }

  restoreRuntime(oldNet, nextNet) {
    if (!oldNet?.components?.length) return;
    const previous = new Map(oldNet.components.map(comp => [comp.id, comp]));
    for (const comp of nextNet.components) {
      const old = previous.get(comp.id);
      if (!old || old.type !== comp.type) continue;
      if (old._out?.length === comp._out.length) comp._out = old._out.slice();
      if (old._in?.length === comp._in.length) comp._in = old._in.slice();
      if (comp.type === 'clock') comp._clockCounter = old._clockCounter || 0;
      if (comp.type === 'chip' && old._internal && comp._internal)
        this.restoreRuntime(old._internal, comp._internal);
    }
  }

  prepareComp(comp, depth, randomize) {
    const inWidths = inWidthsOf(comp, this.lib);
    const outWidths = outWidthsOf(comp, this.lib);
    comp._in = new Array(inWidths.length).fill(0);
    comp._out = randomize ? outWidths.map(width => randomOutWord(width)) : new Array(outWidths.length).fill(0);
    comp._inW = inWidths;
    comp._outW = outWidths;
    comp._evaluated = false;
    if (comp.type === 'clock') {
      comp._clockCounter = 0;
      comp._out[0] = 0;
    }
    if (comp.type === 'chip') {
      const def = this.lib[comp.chipId];
      if (def?.internal && depth < 20) {
        comp._internal = {
          components:clone(def.internal.components || []),
          wires:clone(def.internal.wires || []),
        };
        this.prepareNet(comp._internal, depth + 1, randomize);
        comp._internalById = new Map(comp._internal.components.map(child => [child.id, child]));
        comp._chipInputs = (def.inOrder || []).map(id => comp._internalById.get(id) || null);
        comp._chipOutputs = (def.outOrder || []).map(id => comp._internalById.get(id) || null);
        comp._chipInputMasks = comp._chipInputs.map(input => maskW(input?.width || 1));
        comp._chipOutputMasks = comp._outW.map(maskW);
        this.compileTransition(comp);
      } else {
        comp._internal = null;
        comp._internalById = null;
        comp._chipInputs = null;
        comp._chipOutputs = null;
      }
    }
  }

  prepareNet(net, depth = 0, randomize = true) {
    for (const comp of net.components) this.prepareComp(comp, depth, randomize);
    this.compileNet(net);
  }

  tickOnce() {
    this.tick++;
    const clocks = this.plans.get(this.net)?.clocks || [];
    let clockChanged = false;
    for (const comp of clocks) {
      comp._clockCounter = (comp._clockCounter || 0) + 1;
      const halfPeriod = Math.max(1, Math.min(1000000, Number(comp.period) || 1));
      if (comp._clockCounter >= halfPeriod) {
        comp._clockCounter = 0;
        comp._out[0] = comp._out[0] ? 0 : 1;
        clockChanged = true;
      }
    }
    if (clockChanged) {
      this.inTick = true;
      try { this.simulateNet(this.net); }
      finally { this.inTick = false; }
    }
  }

  flushDisplays() {
    if (this.pendingDisplayOutputs) {
      this.evaluateNodes(this.pendingDisplayOutputs);
      this.pendingDisplayOutputs = null;
    }
    for (const comp of this.pendingDisplays) {
      this.simDepth = comp._displayDepth;
      this.runChip(comp);
    }
    this.simDepth = 0;
    this.pendingDisplays.clear();
  }

  computeInto(comp) {
    const a = (comp._in[0] || 0) >>> 0;
    const b = (comp._in[1] || 0) >>> 0;
    switch (comp.type) {
      case 'in': case 'button': comp._out[0] = norm(comp.value || 0, comp.width || 1); return;
      case 'clock': return;
      case 'and': comp._out[0] = (a & b) & 1; return;
      case 'or': comp._out[0] = (a | b) & 1; return;
      case 'not': comp._out[0] = (~a) & 1; return;
      case 'xor': comp._out[0] = (a ^ b) & 1; return;
      case 'nand': comp._out[0] = (~(a & b)) & 1; return;
      case 'nor': comp._out[0] = (~(a | b)) & 1; return;
      case 'xnor': comp._out[0] = (~(a ^ b)) & 1; return;
      case 'split': {
        let offset = 0;
        for (let i = 0; i < comp._outW.length; i++) {
          const width = comp._outW[i];
          comp._out[i] = norm(a >>> offset, width);
          offset += width;
        }
        return;
      }
      case 'merge': {
        let offset = 0, output = 0;
        for (let i = 0; i < comp._inW.length; i++) {
          const width = comp._inW[i];
          output = (output + (((comp._in[i] || 0) & maskW(width)) * Math.pow(2, offset))) >>> 0;
          offset += width;
        }
        comp._out[0] = norm(output, comp._outW[0] || mergeOutWidth(comp));
        return;
      }
      case 'rom': {
        const rom = comp.rom || {};
        comp._out[0] = norm((rom.data && rom.data[a]) || 0, rom.outWidth || 16);
        return;
      }
      case 'chip': this.runChip(comp); return;
      default: return;
    }
  }

  runChip(comp) {
    // Only stateless sinks can skip intermediate values between published frames.
    if (this.inTick && comp._displaySink) {
      comp._displayDepth = this.simDepth;
      this.pendingDisplays.add(comp);
      return;
    }
    if (this.simDepth > 16) { comp._out.fill(0); return; }
    if (!comp._internal) { comp._out.fill(0); return; }
    const net = comp._internal;
    const chipInputs = comp._chipInputs;
    const chipOutputs = comp._chipOutputs;
    let inputsChanged = !comp._evaluated;
    for (let i = 0; i < chipInputs.length; i++) {
      const input = chipInputs[i];
      if (!input) continue;
      const value = (comp._in[i] & comp._chipInputMasks[i]) >>> 0;
      if (input.value === value) continue;
      input.value = value;
      inputsChanged = true;
    }
    if (!inputsChanged && comp._chipOutputsValid) return;
    if (inputsChanged) {
      this.simDepth++;
      if (!this.inTick && comp._displaySink && this.lib[comp.chipId]?.face?.length) this.evaluateDisplay(comp);
      else if (comp._transition) this.stepTransition(comp);
      else this.simulateNet(net);
      this.simDepth--;
    }
    for (let i = 0; i < comp._out.length; i++) {
      const port = chipOutputs[i];
      comp._out[i] = port ? (port._in[0] & comp._chipOutputMasks[i]) >>> 0 : 0;
    }
    comp._evaluated = true;
    comp._chipOutputsValid = true;
  }

  stepTransition(comp) {
    const {plan, memory, values, known} = comp._transition;
    let key = 0;
    for (const cell of memory) key = (key << 1) | cell._out[0];
    for (const input of comp._chipInputs) key = (key << 1) | input.value;
    if (known[key]) {
      this.transitionTableHits++;
      let word = values[key];
      for (const node of plan.comps) {
        for (let i = 0; i < node._in.length; i++) {
          node._in[i] = word & 1;
          word >>>= 1;
        }
        if (node._out.length) {
          node._out[0] = word & 1;
          word >>>= 1;
        }
      }
      // The next uncached evaluation must compare against its own boundary.
      for (const group of plan.feedback) group.stable = false;
      return;
    }
    const restarts = this.feedbackRestarts;
    this.simulateNet(comp._internal);
    // A restart uses randomness, so its result is specific to this evaluation.
    if (this.feedbackRestarts !== restarts) return;
    let word = 0;
    let bit = 0;
    for (const node of plan.comps) {
      for (const input of node._in) word |= (input & 1) << bit++;
      if (node._out.length) word |= (node._out[0] & 1) << bit++;
    }
    known[key] = 1;
    values[key] = word;
  }

  compileTransition(comp) {
    const plan = this.plans.get(comp._internal);
    // The gate outputs in feedback loops are the only memory of a flat
    // Boolean circuit. The full pin snapshot must fit in one word.
    if (!plan.feedback || plan.comps.some(node =>
      !BOOLEAN_GATES.has(node.type) && node.type !== 'in' && node.type !== 'out')) return;
    if (plan.comps.some(node => [...node._inW, ...node._outW].some(width => width !== 1))) return;
    const ports = comp._chipInputs;
    if (ports.some(port => port?.type !== 'in') ||
        plan.comps.some(node => node.type === 'in' && !ports.includes(node))) return;
    const size = plan.comps.reduce((sum, node) => sum + node._in.length + node._out.length, 0);
    const memory = plan.feedback.filter(group => group.cyclic).flatMap(group => group.nodes);
    const bits = memory.length + ports.length;
    if (size > 32 || bits > 8) return;
    let table = this.transitionTables.get(comp.chipId);
    if (!table) {
      table = {values:new Uint32Array(1 << bits), known:new Uint8Array(1 << bits)};
      this.transitionTables.set(comp.chipId, table);
    }
    comp._transition = {plan, memory, ...table};
  }

  evaluateDisplay(comp) {
    if (comp._displayCache === undefined) {
      comp._displayCache = null;
      const bits = comp._inW.reduce((sum, width) => sum + width, 0);
      if (bits <= 8 && bits > 0) {
        const nodes = [];
        let size = 0, hasKeyboardSource = false;
        const collect = net => {
          for (const node of net.components) {
            nodes.push(node);
            size += node._in.length + node._out.length;
            if (node.type === 'button') hasKeyboardSource = true;
            if (node._internal) collect(node._internal);
          }
        };
        collect(comp._internal);
        if (!hasKeyboardSource && size >= 24 && size <= 8192) {
          comp._displayCache = {nodes, size, entries:new Map()};
        }
      }
    }
    const cache = comp._displayCache;
    if (!cache) {
      this.simulateNet(comp._internal);
      return;
    }
    let key = 0;
    for (let i = 0; i < comp._inW.length; i++) {
      const width = comp._inW[i];
      key = (key << width) | norm(comp._in[i], width);
    }
    const {entries, nodes, size} = cache;
    const saved = entries.get(key);
    let offset = 0;
    if (saved) {
      for (const node of nodes) {
        for (let i = 0; i < node._in.length; i++) node._in[i] = saved[offset++];
        for (let i = 0; i < node._out.length; i++) node._out[i] = saved[offset++];
        if (node.type === 'in') node.value = node._out[0];
      }
      this.displayCacheHits++;
      return;
    }
    this.simulateNet(comp._internal);
    // Bound the saved signal data across all instances.
    const bytes = size * Uint32Array.BYTES_PER_ELEMENT;
    if (entries.size >= 16 || this.displayCacheBytes + bytes > 8 * 1024 * 1024) {
      if (!entries.size) return;
      entries.delete(entries.keys().next().value);
      this.displayCacheBytes -= bytes;
    }
    const words = new Uint32Array(size);
    for (const node of nodes) {
      words.set(node._in, offset);
      offset += node._in.length;
      words.set(node._out, offset);
      offset += node._out.length;
    }
    entries.set(key, words);
    this.displayCacheBytes += bytes;
  }

  compileNet(net) {
    const comps = net.components;
    const byId = new Map(comps.map((comp, index) => [comp.id, index]));
    const outgoing = Array.from({length:comps.length}, () => []);
    const indegree = new Uint32Array(comps.length);
    for (const wire of net.wires) {
      const from = byId.get(wire.from.comp), to = byId.get(wire.to.comp);
      if (from === undefined || to === undefined) continue;
      const dest = comps[to];
      outgoing[from].push({
        source:comps[from], from, fromPin:wire.from.pin,
        dest, to, toPin:wire.to.pin, mask:maskW(dest._inW[wire.to.pin] || 1),
      });
      indegree[to]++;
    }
    const ready = [];
    for (let i = 0; i < comps.length; i++) if (indegree[i] === 0) ready.push(i);
    const order = [];
    for (let head = 0; head < ready.length; head++) {
      const index = ready[head];
      order.push(index);
      for (const edge of outgoing[index]) {
        const to = edge.to;
        if (--indegree[to] === 0) ready.push(to);
      }
    }
    const plan = { comps, outgoing, edges:outgoing.flat(), clocks:comps.filter(comp => comp.type === 'clock'), order:order.length === comps.length ? order : null };
    plan.dirty = new Uint8Array(comps.length).fill(1);
    plan.combinational = !!plan.order && !plan.clocks.length;
    for (let i = 0; i < comps.length; i++) {
      const comp = comps[i];
      if (comp.type !== 'chip') continue;
      const pure = this.plans.get(comp._internal)?.combinational;
      if (!pure) plan.combinational = false;
      comp._displaySink = !!pure && outgoing[i].length === 0;
    }
    plan.sources = order.filter(i => comps[i].type === 'in' || comps[i].type === 'button' || comps[i].type === 'clock');
    if (!plan.order) {
      // Kahn's pass leaves feedback and its downstream dependencies. Peel off
      // the stateless downstream part so it only sees the settled signals.
      const inputs = Array.from({length:comps.length}, () => []);
      const remainingOutputs = new Uint32Array(comps.length);
      for (const edge of plan.edges) {
        inputs[edge.to].push(edge);
        if (indegree[edge.from] && indegree[edge.to]) remainingOutputs[edge.from]++;
      }
      const phase = new Uint8Array(comps.length);
      for (const i of order) phase[i] = 1;
      const suffix = [];
      const tryPeel = i => {
        if (!indegree[i] || phase[i] || remainingOutputs[i]) return;
        const comp = comps[i];
        if (comp.type === 'chip' && !this.plans.get(comp._internal)?.combinational) return;
        phase[i] = 2;
        suffix.push(i);
      };
      for (let i = 0; i < comps.length; i++) tryPeel(i);
      for (let head = 0; head < suffix.length; head++) {
        for (const edge of inputs[suffix[head]]) {
          if (indegree[edge.from] && --remainingOutputs[edge.from] === 0) tryPeel(edge.from);
        }
      }
      plan.prefix = order.map(i => [comps[i], inputs[i]]);
      plan.suffix = suffix.reverse().map(i => [comps[i], inputs[i]]);
      plan.feedback = feedbackGroups(outgoing, inputs, phase).map(group => {
        const nodes = group.map(i => comps[i]);
        const cyclic = group.length > 1 || inputs[group[0]].some(edge => edge.from === edge.to);
        const entries = group.map(i => [comps[i], inputs[i]]);
        if (!cyclic) return {entries, cyclic};
        const members = new Set(group);
        // A settled stateful chip also holds its current outputs when its
        // inputs do not change. Only pure groups can skip oscillation cycles.
        const canHold = nodes.every(comp => comp.type !== 'clock' && comp.type !== 'in' && comp.type !== 'button');
        const deterministic = canHold && nodes.every(comp =>
          (comp.type !== 'chip' || this.plans.get(comp._internal)?.combinational));
        const external = group.flatMap(i => inputs[i].filter(edge => !members.has(edge.from)));
        // For each pin keep the same last driver as the full input sync.
        const drivers = entries.map(([, edges]) =>
          [...new Map(edges.map(edge => [edge.toPin, edge])).values()]);
        const table = this.compileFeedbackTable(nodes, drivers);
        const label = nodes.slice(0, 4).map(comp => comp.label || this.lib[comp.chipId]?.name || comp.type);
        return {
          entries, cyclic, canHold, external, drivers, label, table,
          dirty:new Uint8Array(nodes.length),
          lastInputs:new Uint32Array(external.length),
          compact:deterministic && nodes.reduce((bits, comp) =>
            bits + comp._outW.reduce((sum, width) => sum + width, 0), 0) <= 32,
          nodes, stable:false,
        };
      });
    }
    this.plans.set(net, plan);
    return plan;
  }

  compileFeedbackTable(nodes, drivers) {
    if (nodes.length > 4 || !nodes.every(comp => BOOLEAN_GATES.has(comp.type))) return null;
    const positions = new Map(nodes.map((comp, i) => [comp, i]));
    const boundary = [];
    const routes = drivers.map(edges => edges.map(edge => {
      if (positions.has(edge.source)) return [edge.toPin, positions.get(edge.source)];
      const bit = nodes.length + boundary.length;
      boundary.push(edge);
      return [edge.toPin, bit];
    }));
    const bits = nodes.length + boundary.length;
    if (bits > 8) return null;
    const key = JSON.stringify([nodes.map(comp => comp.type), routes]);
    let values = this.feedbackTables.get(key);
    if (!values) {
      values = new Int16Array(1 << bits).fill(-2);
      this.feedbackTables.set(key, values);
    }
    return {boundary, values};
  }

  evaluateNodes(entries) {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const comp = entry[0];
      const inputs = entry[1];
      let changed = !entry[2];
      if (changed) {
        comp._in.fill(0);
        entry[2] = true;
      }
      for (let j = 0; j < inputs.length; j++) {
        const edge = inputs[j];
        const value = (edge.source._out[edge.fromPin] & edge.mask) >>> 0;
        if (value === comp._in[edge.toPin]) continue;
        comp._in[edge.toPin] = value;
        changed = true;
      }
      if (changed || comp.type === 'in' || comp.type === 'button') this.computeInto(comp);
    }
  }

  simulateNet(net) {
    const plan = this.plans.get(net) || this.compileNet(net);
    const comps = plan.comps;
    if (!comps.length) return;
    if (plan.order) {
      // Initial pass also clears disconnected pins restored from an older net.
      if (!plan.initialized) {
        for (const comp of comps) comp._in.fill(0);
        plan.initialized = true;
      }
      const dirty = plan.dirty;
      for (let j = 0; j < plan.sources.length; j++) dirty[plan.sources[j]] = 1;
      for (let j = 0; j < plan.order.length; j++) {
        const i = plan.order[j];
        if (!dirty[i]) continue;
        dirty[i] = 0;
        const comp = comps[i];
        this.computeInto(comp);
        const edges = plan.outgoing[i];
        for (let k = 0; k < edges.length; k++) {
          const edge = edges[k];
          const value = (comp._out[edge.fromPin] & edge.mask) >>> 0;
          if (edge.dest._in[edge.toPin] === value) continue;
          edge.dest._in[edge.toPin] = value;
          dirty[edge.to] = 1;
        }
      }
      return;
    }
    this.evaluateNodes(plan.prefix);
    for (const group of plan.feedback) {
      if (group.cyclic) this.settleFeedback(group);
      else this.evaluateNodes(group.entries);
    }
    // At the root, peeled outputs cannot drive another network. Within a
    // chip, OUT pins can drive the parent and must be ready immediately.
    if (this.inTick && net === this.net) this.pendingDisplayOutputs = plan.suffix;
    else this.evaluateNodes(plan.suffix);
  }

  settleFeedback(group) {
    const {canHold, external, lastInputs, nodes, drivers} = group;
    if (canHold) {
      let same = group.stable;
      for (let i = 0; i < external.length; i++) {
        const edge = external[i];
        const value = (edge.source._out[edge.fromPin] & edge.mask) >>> 0;
        if (lastInputs[i] !== value) same = false;
        lastInputs[i] = value;
      }
      if (same) {
        this.feedbackStableSkips++;
        return;
      }
    }
    const started = this.feedbackDepth++ === 0 ? performance.now() : null;
    if (!group.initialized) {
      for (const comp of nodes) comp._in.fill(0);
      group.initialized = true;
    }
    const table = group.table;
    let tableKey = 0;
    if (table) {
      for (let i = 0; i < nodes.length; i++) tableKey |= (nodes[i]._out[0] & 1) << i;
      for (let i = 0; i < table.boundary.length; i++) {
        const edge = table.boundary[i];
        tableKey |= (edge.source._out[edge.fromPin] & 1) << (nodes.length + i);
      }
      const result = table.values[tableKey];
      if (result >= 0) {
        this.feedbackTableHits++;
        for (let i = 0; i < nodes.length; i++) nodes[i]._out[0] = (result >>> i) & 1;
        for (let i = 0; i < nodes.length; i++) {
          for (const edge of drivers[i]) {
            nodes[i]._in[edge.toPin] = edge.source._out[edge.fromPin] & 1;
          }
        }
        group.stable = true;
        this.feedbackDepth--;
        if (started !== null) this.feedbackMs += performance.now() - started;
        return;
      }
    }
    group.passes = 0;
    let restarts = 0;
    let converged = this.runFeedback(group);
    if (table && converged) {
      let output = 0;
      for (let i = 0; i < nodes.length; i++) output |= (nodes[i]._out[0] & 1) << i;
      table.values[tableKey] = output;
    }
    if (!converged) {
      for (let attempt = 0; attempt < 16 && !converged; attempt++) {
        restarts++;
        for (const comp of nodes) {
          if (comp.type === 'in' || comp.type === 'button' || comp.type === 'clock') continue;
          if (comp.type === 'chip') comp._chipOutputsValid = false;
          for (let i = 0; i < comp._out.length; i++) comp._out[i] = randomOutWord(comp._outW[i] || 1);
        }
        converged = this.runFeedback(group);
      }
    }
    if (!converged) this.syncFeedbackInputs(group, false);
    group.stable = converged;
    const passes = group.passes;
    this.feedbackPasses += passes;
    this.feedbackRestarts += restarts;
    this.feedbackDepth--;
    if (started !== null) {
      const ms = performance.now() - started;
      this.feedbackMs += ms;
      if (ms > (this.hottestFeedback?.ms ?? 0)) {
        this.hottestFeedback = {ms, size:nodes.length, examples:group.label, passes, restarts, converged};
      }
    }
  }

  syncFeedbackInputs({nodes, drivers, dirty}, force) {
    for (let i = 0; i < nodes.length; i++) {
      const inputs = nodes[i]._in;
      const edges = drivers[i];
      let changed = force;
      for (let j = 0; j < edges.length; j++) {
        const edge = edges[j];
        const value = (edge.source._out[edge.fromPin] & edge.mask) >>> 0;
        if (inputs[edge.toPin] === value) continue;
        inputs[edge.toPin] = value;
        changed = true;
      }
      dirty[i] = changed;
    }
  }

  feedbackPass(group, force) {
    group.passes++;
    this.syncFeedbackInputs(group, force);
    let changed = false;
    const {nodes, dirty} = group;
    for (let i = 0; i < nodes.length; i++) {
      if (!dirty[i]) continue;
      const comp = nodes[i];
      if (comp._out.length === 1) {
        const previous = comp._out[0];
        this.computeInto(comp);
        if (previous !== comp._out[0]) changed = true;
      } else {
        const previous = comp._previous ??= new Uint32Array(comp._out.length);
        previous.set(comp._out);
        this.computeInto(comp);
        for (let j = 0; j < comp._out.length; j++) if (previous[j] !== comp._out[j]) changed = true;
      }
    }
    return !changed;
  }

  packFeedback(nodes) {
    let bits = 0;
    for (const comp of nodes) {
      for (let i = 0; i < comp._outW.length; i++) {
        const width = comp._outW[i];
        bits = width === 32 ? comp._out[i] | 0 : (bits << width) | comp._out[i];
      }
    }
    return bits;
  }

  runFeedback(group) {
    const limit = 64;
    let checkpoint = group.compact ? this.packFeedback(group.nodes) : 0;
    let interval = 1;
    let distance = 0;
    for (let done = 1; done <= limit; done++) {
      if (this.feedbackPass(group, done === 1)) return true;
      if (!group.compact) continue;
      const state = this.packFeedback(group.nodes);
      distance++;
      if (state === checkpoint) {
        // Skip complete periods while preserving the original final phase.
        const remainder = (limit - done) % distance;
        this.feedbackPassesSkipped += limit - done - remainder;
        for (let i = 0; i < remainder; i++) this.feedbackPass(group, false);
        return false;
      }
      if (distance === interval) {
        checkpoint = state;
        interval *= 2;
        distance = 0;
      }
    }
    return false;
  }

  buildSnapshot() {
    const components = [];
    const layout = [];
    let size = 0;
    const seen = new Set();
    const runtimeMaps = new WeakMap();
    const getRuntimeMap = net => {
      let map = runtimeMaps.get(net);
      if (!map) {
        map = new Map(net.components.map(comp => [comp.id, comp]));
        runtimeMaps.set(net, map);
      }
      return map;
    };
    const addComp = (comp, path) => {
      if (seen.has(comp)) return;
      seen.add(comp);
      components.push(comp);
      layout.push([path, size]);
      size += comp._in.length + comp._out.length + (comp.type === 'clock' ? 1 : 0);
    };
    const appendAll = (net, parentPath) => {
      for (const comp of net.components) {
        const path = [...parentPath, comp.id];
        addComp(comp, path);
        if (comp._internal) appendAll(comp._internal, path);
      }
    };
    const appendSpeakers = (net, parentPath, depth = 0) => {
      if (!net || depth > 20) return;
      for (const comp of net.components) {
        const path = [...parentPath, comp.id];
        if (comp.type === 'speaker') addComp(comp, path);
        if (comp.type === 'chip' && comp._internal) appendSpeakers(comp._internal, path, depth + 1);
      }
    };
    const appendPath = (net, path, parentPath) => {
      if (!net || !Array.isArray(path)) return null;
      let current = net, found = null, fullPath = parentPath;
      for (let i = 0; i < path.length; i++) {
        found = current?.components ? getRuntimeMap(current).get(path[i]) : null;
        if (!found) return null;
        fullPath = [...fullPath, found.id];
        addComp(found, fullPath);
        if (i < path.length - 1) {
          if (found.type !== 'chip' || !found._internal) return null;
          current = found._internal;
        }
      }
      return { comp:found, path:fullPath };
    };
    const appendFace = (net, def, parentPath, depth = 0) => {
      if (!net || !def || depth > 20) return;
      for (const item of def.face || []) {
        if (item.kind === 'led' || item.kind === '7seg') {
          const path = [...(Array.isArray(item.via) ? item.via : []), item.compId];
          appendPath(net, path, parentPath);
        } else if (item.kind === 'group') {
          const nested = appendPath(net, item.via || [], parentPath);
          const comp = nested?.comp;
          if (comp?.type === 'chip' && comp._internal)
            appendFace(comp._internal, this.lib[comp.chipId], nested.path, depth + 1);
        }
      }
    };
    for (const comp of this.net.components) {
      const path = [comp.id];
      addComp(comp, path);
      if (!comp._internal) continue;
      if (this.includeNested) appendAll(comp._internal, path);
      else {
        appendFace(comp._internal, this.lib[comp.chipId], path);
        appendSpeakers(comp._internal, path);
      }
    }
    this.layout = layout;
    this.visible = components;
    this.words = new Uint32Array(size);
  }

  state() {
    this.flushDisplays();
    const words = this.words;
    let pos = 0;
    for (const comp of this.visible) {
      for (const input of comp._in) words[pos++] = input;
      for (const output of comp._out) words[pos++] = output;
      if (comp.type === 'clock') words[pos++] = comp._clockCounter;
    }
    return { tick:this.tick, words };
  }
}

