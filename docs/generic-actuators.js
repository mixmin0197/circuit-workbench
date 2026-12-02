// Operating devices (actuators) drawn on a switch contact, IEC 60617 / GB/T 4728.2 section 02-13.
// The actuator hangs off the contact blade on a mechanical linkage (a dashed line, or a chain of short
// strokes) and its glyph at the far end says how the switch is worked:
//   push        [ bar with end ticks pointing back at the contact (E-\)   → momentary button
//   pull        ] bar with end ticks pointing away from the contact (]-\)  → momentary button
//   turn          step of two offset bars joined by one stroke, or one bar   → maintained switch
//                 with its end ticks pointing opposite ways (Z-\)
//   mushroom    ( arc bulging away from the contact (emergency stop)       → latching emergency stop
//   key           small circle at the end of the linkage                    → maintained switch
//   roller        small circle at the free end of the blade, no linkage     → position (limit) switch
//   handwheel     small circle with spokes crossing at its centre           → maintained switch
//   cam           lobe of one arc closed by two strokes meeting at a nose   → position (limit) switch
//   foot          pedal: a slanted stroke off the end of the linkage with   → momentary button
//                 a short stroke square to it at its far end
//   proximity     diamond with one corner on the end of the linkage        → proximity switch (returns when the object leaves)
//   lever         slanted stroke off the end of the linkage ending in a     → maintained switch
//                 small knob (circle)
//   crank         stroke square to the linkage from its end to one side,    → maintained switch
//                 turning outward at its far end as a handle (Γ)
//   removable     small square on the end of the linkage, its far side     → maintained switch
//   handle        a bar reaching past the square on both sides (a T handle sitting in its socket); IEC lists this
//                 symbol (S00178) as lines and squares, but its image could not be read, so the shape is assumed.
//   touch         read from text only (触摸 / TOUCH beside the contact or in   → momentary button (returns when let go)
//                 the box on the linkage); a bare box stays a pull actuator, as IEC draws detector boxes that way.
// A bare bar with no ticks is "manually operated, general" and says nothing; the tag letter rules stand.
// Foot, cam, handwheel, proximity, lever, crank, touch and removable handle are also read from text beside the contact (脚踏 / FOOT,
// 凸轮 / CAM, 手轮 / HANDWHEEL, 接近 / PROX, 杠杆 / LEVER, 曲柄 / CRANK, 触摸 / TOUCH, 可拆卸手柄 / REMOVABLE HANDLE).
// A changeover contact (common, break and make) on an S tag worked by turning, a key, a handwheel, a lever, a crank or a removable handle is a two-way
// selector switch: the common rests on the break side and stays on the make side once turned.
// Every result is a candidate for review.
import {retype} from './generic-symbols.js?v=public-generic-symbols-v2';

const SWITCHES = ['switch34', 'buttonNO', 'buttonNC', 'limitNO', 'limitNC', 'switch', 'switchNC', 'estop', 'estopAuxNO', 'contactNO', 'contactNC'];
const KINDS = {
  push: {text: '推动操作（按钮，松手复位）', no: 'buttonNO', nc: 'buttonNC'},
  pull: {text: '拉拔操作（松手复位）', no: 'buttonNO', nc: 'buttonNC'},
  foot: {text: '脚踏操作（松开复位）', no: 'buttonNO', nc: 'buttonNC'},
  turn: {text: '旋转操作（保持型旋钮）', no: 'switch', nc: 'switchNC'},
  key: {text: '钥匙操作（保持型）', no: 'switch', nc: 'switchNC'},
  mushroom: {text: '蘑菇头急停（按下锁定）', no: 'estopAuxNO', nc: 'estop'},
  roller: {text: '滚轮操作（行程开关）', no: 'limitNO', nc: 'limitNC'},
  cam: {text: '凸轮操作（行程开关）', no: 'limitNO', nc: 'limitNC'},
  handwheel: {text: '手轮操作（保持型）', no: 'switch', nc: 'switchNC'},
  proximity: {text: '接近操作（物体离开后复位）', no: 'limitNO', nc: 'limitNC'},
  lever: {text: '杠杆操作（保持型）', no: 'switch', nc: 'switchNC'},
  crank: {text: '曲柄操作（保持型）', no: 'switch', nc: 'switchNC'},
  touch: {text: '触摸操作（松手复位）', no: 'buttonNO', nc: 'buttonNC'},
  removable: {text: '可拆卸手柄操作（保持型）', no: 'switch', nc: 'switchNC'},
};
const MAINTAINED = ['turn', 'key', 'handwheel', 'lever', 'crank', 'removable'];
const KEY_TEXT = /^(?:钥匙|钥匙开关|KEY)$/i, FOOT_TEXT = /^(?:脚踏|脚踏开关|FOOT|PEDAL)$/i;
const CAM_TEXT = /^(?:凸轮|凸轮开关|CAM)$/i, WHEEL_TEXT = /^(?:手轮|HANDWHEEL|HAND\s*WHEEL)$/i;
const PROX_TEXT = /^(?:接近|接近开关|PROX|PROXIMITY)$/i, LEVER_TEXT = /^(?:杠杆|杠杆开关|LEVER)$/i, CRANK_TEXT = /^(?:曲柄|曲柄开关|CRANK)$/i;
const TOUCH_TEXT = /^(?:触摸|触摸开关|TOUCH)$/i, HANDLE_TEXT = /^(?:可拆卸手柄|拆卸手柄|REMOVABLE\s*HANDLE)$/i;

const segDist = (p, l) => {
  const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / L2));
  return Math.hypot(p.x - l.a.x - t * dx, p.y - l.a.y - t * dy);
};
const len = l => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);

export function refineActuators(devs, {g, curves, circles, blocks, H, tagLetter}) {
  const prims = (g.primitives || []).filter(l => len(l) > 0.05 * H);
  const solid = prims.filter(l => !l.dashed);
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  // Some exporters trace a mushroom head as a filled half disc of short straight strokes, with no curve command.
  // Closed, so a filled round dot (a junction) still reads as a full circle and is left out.
  const flatDomes = (g.paths || []).filter(p => p.filled && !p.dashed && (p.commands || []).filter(c => c[0] === 'L').length >= 6 && Math.max(p.w, p.h) < 3 * H)
    .map(p => { const start = {x: p.commands[0][1], y: p.commands[0][2]}; return {x: p.x, y: p.y, w: p.w, h: p.h, start, end: start}; });
  const heads = curves.concat(flatDomes);
  for (const d of devs) {
    const changeover = d.type === 'changeover';
    if (changeover ? !/^S/.test(tagLetter(d.tag || '')) : !SWITCHES.includes(d.type) || d.ports?.length !== 2 || d.sensing) continue;  // a sensing switch's box names what it senses
    const at = d.span ? d : spanFromPorts(d);
    if (/^contact/.test(d.type) && /^[KQF]/.test(tagLetter(d.tag || ''))) continue;  // relay and breaker contacts are not worked by hand
    const A = at.vertical ? 'y' : 'x', C = at.vertical ? 'x' : 'y', c = at.axis, [s0, s1] = at.span, gap = s1 - s0;
    const inBox = p => p.x > d.box.x - 0.4 * H && p.x < d.box.x + d.box.w + 0.4 * H && p.y > d.box.y - 0.4 * H && p.y < d.box.y + d.box.h + 0.4 * H;
    // The blade hinges on this contact's own wire; a neighbouring pole's blade can fall inside a box stretched by a linkage.
    const blade = d.blades?.[0] || solid.filter(l => inBox(l.a) && inBox(l.b) && Math.abs(l.a[C] - l.b[C]) > 0.15 * H && Math.abs(l.a[A] - l.b[A]) > 0.3 * gap &&
      Math.min(Math.abs(l.a[C] - c), Math.abs(l.b[C] - c)) < 0.5 * H).sort((u, v) => len(v) - len(u))[0];
    if (!blade) continue;
    let found = findActuator({d, blade, A, C, c, s0, s1, gap, prims, solid, curves: heads, circles, H})
      || textActuator(d, blocks, textAt, H);
    // A push or pull box that says it is touched (触摸 / TOUCH in it or beside it) is a touch actuator.
    if (found && ['push', 'pull'].includes(found.kind) && textActuator(d, blocks, textAt, H)?.kind === 'touch') found = {...found, kind: 'touch', by: 'text'};
    if (!found) continue;
    d.actuator = found.kind;
    if (found.at) d.actuatorAt = found.at;
    if (changeover) {
      if (!MAINTAINED.includes(found.kind)) { d.evidence = [...(d.evidence || []), {feature: 'generic_actuator_' + found.kind, count: 1}]; continue; }
      // Ports come as common, break, make: the selector's C rests on 1 and goes to 2 when turned.
      const labels = d.ports.map(p => p.label);
      d.ports = d.ports.map((p, k) => ({...p, id: ['C', '1', '2'][k]}));
      d.type = 'selector';
      delete d.ref;
      delete d.contactPair;
      d.displayName = '通用识别 · selector';
      d.description = '通用规则识别：转换开关（公共端 ' + labels[0] + '，静止时接 ' + labels[1] + '，转动后接 ' + labels[2] + '）；执行机构为' + KINDS[found.kind].text + '；待核对';
      d.evidence = [...(d.evidence || []), {feature: 'generic_changeover_actuator_' + found.kind + (found.by ? '_' + found.by : ''), count: 1}];
      continue;
    }
    const nc = /NC$/.test(d.type) || d.type === 'estop';
    const kind = KINDS[found.kind];
    // Explicit emergency-stop tag or text outranks a push bracket: many E-stops are drawn with the plain push glyph.
    if (/^estop/.test(d.type) && ['push', 'pull'].includes(found.kind)) { d.evidence = [...(d.evidence || []), {feature: 'generic_actuator_' + found.kind, count: 1}]; continue; }
    const target = nc ? kind.nc : kind.no;
    // A specialist 3/4 hand contact is already a maintained switch; only a different way of working it changes the type.
    if (d.type === 'switch34') {
      if (target === 'switch') { d.evidence = [...(d.evidence || []), {feature: 'generic_actuator_' + found.kind, count: 1}]; continue; }
      d.printedLabels ??= d.ports.map(p => p.label);
    }
    retype(d, target, {feature: 'actuator_' + found.kind + (found.by ? '_' + found.by : ''), text: '执行机构为' + kind.text + (found.by === 'text' ? '（据旁注）' : '')});
  }
  return devs;
}

// A hand switch with many poles prints its tag once, by the poles nearest its head; the far poles of a long linkage are too far
// from it and come out untagged (an untagged make pole, or a break pole named only provisionally). A pole crossed by the same
// linkage stroke (one solid or dashed stroke, square to the contacts, inside both wire gaps) as a pole tagged as a hand switch
// takes that tag. A stroke that merely runs past a pole, or one shared only with relay or breaker contacts, gives nothing.
export function adoptLinkedPoles(devs, {prims, H, tagLetter}) {
  const POLE = /^(?:button|contact)(?:NO|NC)$/;
  const untagged = d => POLE.test(d.type) && d.span && d.ports?.length === 2 && (!d.tag || (d.temporaryTag && /^常闭触点（临时）$/.test(d.tag)));
  const owners = devs.filter(d => POLE.test(d.type) && d.span && d.tag && !d.temporaryTag && /^S/.test(tagLetter(d.tag)));
  for (const d of devs.filter(untagged)) {
    const A = d.vertical ? 'y' : 'x', C = d.vertical ? 'x' : 'y';
    const crosses = (l, e) => l.a[A] > e.span[0] + 0.1 * H && l.a[A] < e.span[1] - 0.1 * H && Math.min(l.a[C], l.b[C]) < e.axis + 0.9 * H && Math.max(l.a[C], l.b[C]) > e.axis - 0.9 * H;
    const strokes = prims.filter(l => Math.abs(l.a[A] - l.b[A]) < 0.15 * H && crosses(l, d));
    const owner = owners.filter(e => e.vertical === d.vertical && Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H &&
      Math.abs(e.axis - d.axis) > 0.5 * H && strokes.some(l => crosses(l, e))).sort((u, v) => Math.abs(u.axis - d.axis) - Math.abs(v.axis - d.axis))[0];
    if (!owner) continue;
    d.tag = owner.tag; delete d.temporaryTag;
    d.evidence = [...(d.evidence || []), {feature: 'generic_tag_from_shared_linkage', count: 1}];
  }
  // One unbroken solid linkage stroke works one device: poles on it that took a neighbouring device's tag (printed nearer to
  // them than their own, which sits beyond the far end of a long row) go back to the tag printed closest to its own pole.
  const solid = prims.filter(l => !l.dashed && Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) > 3 * H);
  for (const l of solid) {
    const on = devs.filter(d => POLE.test(d.type) && d.span && d.ports?.length === 2 && d.tag && !d.temporaryTag && /^S/.test(tagLetter(d.tag)) && (() => {
      const A = d.vertical ? 'y' : 'x', C = d.vertical ? 'x' : 'y';
      return Math.abs(l.a[A] - l.b[A]) < 0.15 * H && l.a[A] > d.span[0] + 0.1 * H && l.a[A] < d.span[1] - 0.1 * H &&
        Math.min(l.a[C], l.b[C]) < d.axis + 0.9 * H && Math.max(l.a[C], l.b[C]) > d.axis - 0.9 * H; })());
    if (on.length < 3 || new Set(on.map(d => d.tag)).size < 2 || on.some(d => d.vertical !== on[0].vertical) ||
      on.some(d => Math.abs(d.span[0] - on[0].span[0]) > 0.5 * H || Math.abs(d.span[1] - on[0].span[1]) > 0.5 * H)) continue;
    const best = on.filter(d => d.tagDist !== undefined).sort((u, v) => u.tagDist - v.tagDist)[0];
    if (!best) continue;
    for (const d of on) if (d.tag !== best.tag) {
      d.tag = best.tag;
      d.evidence = [...(d.evidence || []), {feature: 'generic_tag_from_shared_linkage', count: 1}];
    }
  }
  return devs;
}

// IEC 60947-5-5 emergency stops usually break two circuits: two NC poles side by side over one wire gap, one tag, one
// mushroom head worked through a shared linkage. Exactly two such poles are one double-break stop (estop2NC); each pole
// keeps its own printed terminals, so equal numbers on the two poles do not short them together.
// Larger bodies carry more poles on the same linkage, some of them make contacts (a feedback contact, 3-4): two break
// and one make pole become the 2NC + 1NO assembly (estop2NC1NO); any other set of up to six poles with at least one
// break pole becomes estopMulti, which keeps each pole's kind (poleKinds, in order across the drawing).
const ESTOP_POLES = 6;
export function groupEstopPoles(devs, H) {
  for (const d of [...devs]) {
    if (d.type !== 'estop' || !d.span || !devs.includes(d)) continue;
    const same = devs.filter(e => ['estop', 'estopAuxNO'].includes(e.type) && e.tag && e.tag === d.tag && e.span && e.vertical === d.vertical && e.ports?.length === 2 &&
      Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H).sort((u, v) => u.axis - v.axis);
    // The poles side by side, each within a few text heights of the next, that include this one.
    const runs = [];
    for (const e of same) if (runs.length && Math.abs(e.axis - runs.at(-1).at(-1).axis) < 6 * H) runs.at(-1).push(e); else runs.push([e]);
    const row = runs.find(r => r.includes(d));
    if (row.length < 2 || row.length > ESTOP_POLES || !row.some(e => e.actuator === 'mushroom')) continue;
    const kinds = row.map(e => e.type === 'estop' ? 'NC' : 'NO'), nc = row.filter(e => e.type === 'estop'), no = row.filter(e => e.type !== 'estop');
    const label = (e, i, k) => ((e.printedLabels || [])[i] || e.ports[i].label || String(i + 1)) + ' · 触点' + k;
    const xs = row.flatMap(e => [e.box.x, e.box.x + e.box.w]), ys = row.flatMap(e => [e.box.y, e.box.y + e.box.h]);
    const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    const head = row.find(e => e.actuator === 'mushroom');
    let change;
    if (row.length === 2 && !no.length) {
      const [a, b] = row;
      change = {type: 'estop2NC', ports: [{...a.ports[0], id: '1A', label: label(a, 0, 1)}, {...a.ports[1], id: '2A', label: label(a, 1, 1)},
        {...b.ports[0], id: '1B', label: label(b, 0, 2)}, {...b.ports[1], id: '2B', label: label(b, 1, 2)}],
        description: '通用规则识别：双常闭急停按钮；同一位号、并排跨同一断口的两个常闭触点由一个蘑菇头联动，按下锁定时同时断开；两组端子各自独立；待核对',
        feature: 'generic_two_nc_poles_one_mushroom'};
    } else if (nc.length === 2 && no.length === 1) {
      const [a, b] = nc, [c] = no;
      change = {type: 'estop2NC1NO', ports: [{...a.ports[0], id: '1A', label: label(a, 0, 1)}, {...a.ports[1], id: '2A', label: label(a, 1, 1)},
        {...b.ports[0], id: '1B', label: label(b, 0, 2)}, {...b.ports[1], id: '2B', label: label(b, 1, 2)},
        {...c.ports[0], id: '3', label: label(c, 0, 3)}, {...c.ports[1], id: '4', label: label(c, 1, 3)}],
        description: '通用规则识别：急停按钮总成（两常闭加一常开）；同一位号、并排跨同一断口的三个触点由一个蘑菇头联动，按下锁定时两组常闭断开、常开反馈闭合；三组端子各自独立；待核对',
        feature: 'generic_two_nc_one_no_poles_one_mushroom'};
    } else {
      const ids = Array.from({length: ESTOP_POLES}, (_, k) => [`${k + 1}A`, `${k + 1}B`]).flat();
      const ports = row.flatMap((e, k) => [{...e.ports[0], id: `${k + 1}A`, label: label(e, 0, k + 1)}, {...e.ports[1], id: `${k + 1}B`, label: label(e, 1, k + 1)}]);
      change = {type: 'estopMulti', ports, hiddenPorts: ids.slice(ports.length), poleKinds: kinds,
        description: `通用规则识别：急停按钮，${row.length}组触点（${kinds.map((t, k) => '触点' + (k + 1) + (t === 'NC' ? '常闭' : '常开')).join('、')}）由一个蘑菇头联动；按下锁定时常闭组断开、常开组闭合；各组端子各自独立；待核对`,
        feature: 'generic_' + nc.length + '_nc_' + no.length + '_no_poles_one_mushroom'};
    }
    const keep = row[0];
    const {feature, ...rest} = change;
    Object.assign(keep, {...rest, box, maskBoxes: [box], ...(change.type === 'estop2NC' ? {} : {actuator: 'mushroom', ...(head.actuatorAt ? {actuatorAt: head.actuatorAt} : {})}), displayName: '通用识别 · ' + change.type,
      evidence: [...(keep.evidence || []), {feature, count: row.length}]});
    delete keep.printedLabels;
    for (const e of row.slice(1)) devs.splice(devs.indexOf(e), 1);
  }
  return devs;
}

// Specialist recognizers place a contact by its terminals: ports at both ends, no wire gap recorded.
// A three-position selector (left - stop - right) is drawn as two make contacts side by side over one wire gap, one tag,
// worked by one turn glyph, with the two end positions spelled out beside the knob (左 / 右, LEFT / RIGHT, CCW / CW).
// Each end position closes one contact; the middle position closes none. Without that legend two poles under one knob
// are a plain two-pole switch and stay as they are. The drawing does not say which contact belongs to which position:
// the position named first (the upper line, or the left word of 左-0-右) is matched with the contact nearest the knob,
// and the result is marked for review.
const LEFT_WORD = /左|LEFT|(?<![A-Z])CCW(?![A-Z])|逆时针/i, RIGHT_WORD = /右|RIGHT|(?<![A-Z])CW(?![A-Z])|顺时针/i;
export function groupSelectorPoles(devs, {blocks, H}) {
  const textAt = b => b.center || {x: b.x + b.w / 2, y: b.y - b.h / 2};
  for (const d of [...devs]) {
    if (d.type !== 'switch' || d.actuator !== 'turn' || !d.actuatorAt || !d.span || !devs.includes(d)) continue;
    const row = devs.filter(e => ['switch', 'buttonNO'].includes(e.type) && e.tag && e.tag === d.tag && e.span && e.vertical === d.vertical &&
      (!e.actuator || e.actuator === 'turn') && Math.abs(e.span[0] - d.span[0]) < 0.5 * H && Math.abs(e.span[1] - d.span[1]) < 0.5 * H && Math.abs(e.axis - d.axis) < 6 * H);
    if (row.length !== 2) continue;
    const C = d.vertical ? 'x' : 'y', knob = d.actuatorAt;
    const legend = blocks.filter(b => { const q = textAt(b); return Math.hypot(q.x - knob.x, q.y - knob.y) < 8 * H; })
      .map(b => ({t: String(b.text).trim(), q: textAt(b)})).filter(o => LEFT_WORD.test(o.t) || RIGHT_WORD.test(o.t));
    // Either one line per end position, or one line naming both (左-0-右), read left to right.
    const lefts = legend.filter(o => !RIGHT_WORD.test(o.t)), rights = legend.filter(o => !LEFT_WORD.test(o.t)), both = legend.filter(o => LEFT_WORD.test(o.t) && RIGHT_WORD.test(o.t));
    let leftFirst, words;
    if (lefts.length === 1 && rights.length === 1 && !both.length) {
      leftFirst = (lefts[0].q.y - rights[0].q.y || lefts[0].q.x - rights[0].q.x) < 0; words = `“${lefts[0].t}”“${rights[0].t}”两个档位`;
    } else if (both.length === 1 && legend.length === 1) {
      leftFirst = both[0].t.search(LEFT_WORD) < both[0].t.search(RIGHT_WORD); words = `“${both[0].t}”`;
    } else continue;
    const [near, far] = row.sort((u, v) => Math.abs(u.axis - knob[C]) - Math.abs(v.axis - knob[C]));
    const [a, b] = leftFirst ? [near, far] : [far, near];
    const label = (e, i, k) => ((e.printedLabels || [])[i] || e.ports[i].label || String(i + 1)) + ' · 触点' + k;
    const ports = [{...a.ports[0], id: '3A', label: label(a, 0, 1)}, {...a.ports[1], id: '4A', label: label(a, 1, 1)},
      {...b.ports[0], id: '4B', label: label(b, 0, 2)}, {...b.ports[1], id: '3B', label: label(b, 1, 2)}];
    const xs = row.flatMap(e => [e.box.x, e.box.x + e.box.w]), ys = row.flatMap(e => [e.box.y, e.box.y + e.box.h]);
    const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
    Object.assign(a, {type: 'selectorLR', box, maskBoxes: [box], ports, position: 0, actuator: 'turn', actuatorAt: knob, displayName: '通用识别 · selectorLR',
      description: `通用规则识别：左—停—右选择开关；同一位号、并排跨同一断口的两个常开触点由一个旋钮操作，旁边标着${words}；左位只闭合触点1，右位只闭合触点2，中位两组断开；哪个触点对应哪个档位是按图示排列推断的，待核对`,
      evidence: [...(a.evidence || []).filter(e => !/^generic_actuator_turn$/.test(e.feature)), {feature: 'generic_two_no_poles_one_turn_left_right_legend', count: 2}]});
    delete a.printedLabels;
    devs.splice(devs.indexOf(b), 1);
  }
  return devs;
}

function spanFromPorts(d) {
  const [p, q] = d.ports;
  const vertical = Math.abs(p.x - q.x) < Math.abs(p.y - q.y), A = vertical ? 'y' : 'x', C = vertical ? 'x' : 'y';
  return {vertical, axis: (p[C] + q[C]) / 2, span: [Math.min(p[A], q[A]), Math.max(p[A], q[A])]};
}

function findActuator({d, blade, A, C, c, s0, s1, gap, prims, solid, curves, circles, H}) {
  // Roller: a small circle at the free end of the blade.
  const free = Math.abs(blade.a[C] - c) > Math.abs(blade.b[C] - c) ? blade.a : blade.b;
  const roller = circles.find(s => { const r = (s.w + s.h) / 4, q = {x: s.x + s.w / 2, y: s.y + s.h / 2};
    return r > 0.12 * H && r < 0.65 * H && Math.hypot(q.x - free.x, q.y - free.y) < r + 0.5 * H; });
  if (roller) return {kind: 'roller'};

  // One long solid stroke square to the contacts, running through this blade and on to an emergency-stop head: the linkage of
  // an emergency stop with five or six poles. Only the mushroom head counts, so a wire crossing a contact is no linkage.
  for (const l of prims) {
    if (l.dashed || Math.abs(l.a[A] - l.b[A]) >= 0.15 * H || len(l) < 1 * H || l.a[A] <= s0 + 0.1 * gap || l.a[A] >= s1 - 0.1 * gap) continue;
    const at = (l.a[A] + l.b[A]) / 2, dA = blade.b[A] - blade.a[A], t = dA ? (at - blade.a[A]) / dA : -1;
    if (t < -0.1 || t > 1.1) continue;
    const bx = blade.a[C] + t * (blade.b[C] - blade.a[C]);
    if (bx < Math.min(l.a[C], l.b[C]) - 0.9 * H || bx > Math.max(l.a[C], l.b[C]) + 0.9 * H) continue;
    for (const side of [-1, 1]) {
      const end = (l.a[C] - l.b[C]) * side > 0 ? l.a : l.b, reach = (end[C] - c) * side;
      if (reach < 0.5 * H || reach > 50 * H) continue;
      const F = {[A]: at, [C]: end[C]};
      if (glyphAt({F, A, C, side, solid: solid.filter(m => m !== l), curves, circles, H}) === 'mushroom') return {kind: 'mushroom', at: {x: F.x, y: F.y}};
    }
  }
  // Linkage: strokes square to the contact axis, starting at the blade, running sideways.
  const across = prims.filter(l => Math.abs(l.a[A] - l.b[A]) < 0.15 * H && l.a[A] > s0 + 0.1 * gap && l.a[A] < s1 - 0.1 * gap && (l.dashed || len(l) < 8 * H));
  const rows = [];
  for (const l of across) {
    const row = rows.find(r => Math.abs(r.at - l.a[A]) < 0.3 * H);
    if (row) row.parts.push(l); else rows.push({at: l.a[A], parts: [l]});
  }
  for (const row of rows) for (const side of [-1, 1]) {
    // Walk outward from the blade along this row, link by link.
    // A linkage shared by several poles runs straight through each blade, so a link may start a little past this one.
    const parts = row.parts.filter(l => Math.max((l.a[C] - c) * side, (l.b[C] - c) * side) > 0 && Math.min((l.a[C] - c) * side, (l.b[C] - c) * side) > -2 * H)
      .map(l => { const n = Math.min(l.a[C] * side, l.b[C] * side), f = Math.max(l.a[C] * side, l.b[C] * side); return {l, n, f}; })
      .sort((u, v) => u.n - v.n);
    const start = parts.find(p => segDist(Object.assign({[A]: row.at}, {[C]: p.n * side}), blade) < 0.9 * H);
    if (!start) continue;
    const chain = [start];
    // Links stay on one line: two linkages side by side can fall into one row, and a glyph's tick is not a link.
    // Dashed paths link up end to end; a chain of short solid strokes (a dash pattern drawn stroke by stroke) needs real gaps.
    for (const p of parts) { const prev = chain.at(-1);
      if (p !== start && p.l.dashed === start.l.dashed && Math.abs(p.l.a[A] + p.l.b[A] - prev.l.a[A] - prev.l.b[A]) < 0.3 * H && p.n > prev.n && p.n - prev.f < 1.2 * H && p.n >= prev.f - 0.1 && (p.l.dashed || p.n - prev.f > 0.1 * H)) chain.push(p); }
    const reach = chain.at(-1).f - start.n;
    const linkage = chain.some(p => p.l.dashed) || chain.length >= 2;
    // A dashed linkage may run on through other poles of the same switch, so it may be longer (up to six poles). A solid one
    // that long is taken only when it ends at an emergency-stop head (five or six poles on one mushroom).
    if (reach < 1 * H || reach > 50 * H) continue;
    const F = {[A]: (chain.at(-1).l.a[A] + chain.at(-1).l.b[A]) / 2, [C]: chain.at(-1).f * side}, used = new Set(chain.map(p => p.l));
    const kind = glyphAt({F, A, C, side, solid: solid.filter(l => !used.has(l)), curves, circles, H});
    if (reach > 10 * H && !chain.some(p => p.l.dashed) && kind !== 'mushroom') continue;
    if (kind && (linkage || kind !== 'manual')) return kind === 'manual' ? null : {kind, at: {x: F.x, y: F.y}};
  }
  return null;
}

function glyphAt({F, A, C, side, solid, curves, circles, H}) {
  const t = p => (p[C] - F[C]) * side, along = p => p[A] - F[A];
  const near = p => t(p) > -0.6 * H && t(p) < 2.6 * H && Math.abs(along(p)) < 2 * H;
  const lines = solid.filter(l => near(l.a) && near(l.b));
  const close = (p, q, d) => Math.hypot(p.x - q.x, p.y - q.y) < d;
  const slant = lines.filter(l => { const dA = Math.abs(l.a[A] - l.b[A]), dC = Math.abs(l.a[C] - l.b[C]); return dA > 0.4 * len(l) && dC > 0.4 * len(l); });
  // Slanted strokes with one end at p, and their other ends.
  const from = (p, not = []) => slant.filter(l => !not.includes(l)).flatMap(l => [[l.a, l.b], [l.b, l.a]].filter(([e]) => close(e, p, 0.3 * H)).map(([, o]) => ({l, o})));
  // Proximity: a diamond, one corner on the end of the linkage, two strokes out to the sides and two closing at the far corner.
  for (const a of from(F)) for (const b of from(F, [a.l])) {
    if (Math.sign(along(a.o)) === Math.sign(along(b.o)) || t(a.o) < 0.2 * H || t(b.o) < 0.2 * H) continue;
    for (const u of from(a.o, [a.l, b.l])) for (const v of from(b.o, [a.l, b.l, u.l]))
      if (close(u.o, v.o, 0.3 * H) && t(u.o) > Math.max(t(a.o), t(b.o)) + 0.2 * H) return 'proximity';
  }
  // Lever: a slanted stroke from the end of the linkage ending on the rim of a small knob.
  for (const s of circles) {
    const q = {x: s.x + s.w / 2, y: s.y + s.h / 2}, r = (s.w + s.h) / 4;
    if (r < 0.12 * H || r > 0.6 * H || t(q) <= 0) continue;
    // The arm stays outside the knob (a spoke inside a key's circle is not an arm).
    if (from(F).some(a => Math.abs(Math.hypot(a.o.x - q.x, a.o.y - q.y) - r) < 0.25 * H && segDist(q, a.l) > 0.6 * r)) return 'lever';
  }
  // Key: a small closed circle beyond the end of the linkage. With two or more spokes crossing at its centre
  // (strokes through the centre that stay inside the rim) it is a handwheel.
  const key = circles.find(s => { const q = {x: s.x + s.w / 2, y: s.y + s.h / 2}, r = (s.w + s.h) / 4;
    return near(q) && r > 0.15 * H && r < 0.9 * H && t(q) > 0; });
  if (key) {
    const q = {x: key.x + key.w / 2, y: key.y + key.h / 2}, r = (key.w + key.h) / 4;
    const spokes = solid.filter(l => segDist(q, l) < 0.15 * H && [l.a, l.b].every(e => close(e, q, r + 0.2 * H)));
    return spokes.length >= 2 ? 'handwheel' : 'key';
  }
  // Mushroom head: an open arc wider along the contact than it is deep, bulging away from the contact.
  const dome = curves.find(k => {
    if (k.start && k.end && Math.hypot(k.start.x - k.end.x, k.start.y - k.end.y) < 0.1 * H && Math.abs(k.w - k.h) < 0.25 * Math.max(k.w, k.h)) return false;  // a full circle
    const lo = {[A]: d0(k, A), [C]: side > 0 ? d0(k, C) : d1(k, C)}, hi = {[A]: d1(k, A), [C]: side > 0 ? d1(k, C) : d0(k, C)};
    const wide = d1(k, A) - d0(k, A), deep = t(hi) - t(lo);
    return near(lo) && near(hi) && wide > 0.7 * H && deep > 0.15 * H && deep < 0.8 * wide && t(lo) > -0.4 * H && Math.abs(along(lo) + along(hi)) < 0.6 * wide;
  });
  // Cam: a lobe of one arc whose two ends are closed by straight strokes meeting at a nose.
  const cam = curves.find(k => k.start && k.end && lines.some(u => lines.some(v => {
      if (u === v) return false;  // a closed head (start = end) would otherwise pair a stroke with itself
      const fu = [u.a, u.b].find(e => close(e, k.start, 0.2 * H)), fv = [v.a, v.b].find(e => close(e, k.end, 0.2 * H));
      if (!fu || !fv) return false;
      return close(fu === u.a ? u.b : u.a, fv === v.a ? v.b : v.a, 0.2 * H);
    })));
  if (cam) return 'cam';
  if (dome) return 'mushroom';
  // The bar is often stored as two strokes meeting where the linkage joins it; join collinear strokes end to end.
  const bars = joinBars(lines.filter(l => Math.abs(l.a[C] - l.b[C]) < 0.15 * H && Math.abs(l.a[A] - l.b[A]) > 0.25 * H), A, C, H);
  const ticks = lines.filter(l => Math.abs(l.a[A] - l.b[A]) < 0.15 * H && len(l) > 0.15 * H && len(l) < 1.6 * H);
  // Push / pull: one bar across the end of the linkage, a tick at each end.
  const bar = bars.filter(l => Math.abs(t(l.a)) < 0.5 * H && Math.min(along(l.a), along(l.b)) < 0.2 * H && Math.max(along(l.a), along(l.b)) > -0.2 * H &&
    len(l) > 0.6 * H && len(l) < 3.5 * H).sort((u, v) => len(v) - len(u))[0];
  if (bar) {
    const ends = [bar.a, bar.b], dir = [], tips = [];
    for (const e of ends) {
      const tick = ticks.find(k => [k.a, k.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.35 * H));
      if (tick) { const other = Math.hypot(tick.a.x - e.x, tick.a.y - e.y) < Math.hypot(tick.b.x - e.x, tick.b.y - e.y) ? tick.b : tick.a; dir.push(Math.sign(t(other) - t(e))); tips.push(other); }
    }
    // Beyond the bar, parallel to it: bars whose depth from it lies in [d0, d1].
    const beyond = (d0, d1) => bars.filter(l => l !== bar && t(l.a) - t(bar.a) > d0 && t(l.a) - t(bar.a) < d1);
    // Removable handle: both ticks run outward to a far side that closes a small square, and that far side (or a bar laid on
    // it) reaches past both ticks as a handle. A closed square alone is a detector box and stays a pull actuator.
    if (tips.length === 2 && dir[0] > 0 && dir[1] > 0) {
      const depth = (t(tips[0]) + t(tips[1])) / 2, lo = Math.min(...tips.map(along)), hi = Math.max(...tips.map(along));
      const handle = depth > 0.5 * len(bar) && beyond(depth - 0.25 * H, depth + 0.25 * H).find(l =>
        Math.min(along(l.a), along(l.b)) < lo - 0.25 * H && Math.max(along(l.a), along(l.b)) > hi + 0.25 * H);
      if (handle) return 'removable';
    }
    // Crank: the bar runs from the end of the linkage to one side only, and its far end turns outward as a handle.
    const atF = ends.findIndex(e => Math.abs(along(e)) < 0.35 * H);
    if (atF >= 0 && Math.abs(t(ends[atF])) < 0.35 * H) {
      const far = ends[1 - atF], touching = e => k => [k.a, k.b].some(q => close(q, e, 0.35 * H));
      const handle = ticks.find(k => touching(far)(k) && Math.max(t(k.a), t(k.b)) > t(far) + 0.3 * H && Math.min(t(k.a), t(k.b)) > t(far) - 0.2 * H);
      if (handle && !ticks.some(touching(ends[atF]))) return 'crank';
    }
    if (dir.length === 2 && dir[0] === dir[1]) return dir[0] < 0 ? 'push' : 'pull';
    // Ticks pointing opposite ways make the Z of "operated by turning" (IEC 60617 02-13-05).
    if (dir.length === 2 && dir[0] && dir[1] && dir[0] !== dir[1]) return 'turn';
    if (!dir.length && Math.max(along(bar.a), along(bar.b)) > 0.3 * H && Math.min(along(bar.a), along(bar.b)) < -0.3 * H) return 'manual';
  }
  // Foot: a pedal, one slanted stroke leaving the end of the linkage outward, with a short stroke square to it at its far end.
  for (const p of slant) {
    const s = [p.a, p.b].find(e => close(e, F, 0.35 * H)), f = s && (s === p.a ? p.b : p.a);
    if (!s) continue;
    const toe = lines.find(q => [q.a, q.b].some(e => close(e, f, 0.2 * H)) &&
      Math.abs(((q.b.x - q.a.x) * (p.b.x - p.a.x) + (q.b.y - q.a.y) * (p.b.y - p.a.y)) / len(q) / len(p)) < 0.35);
    if (toe) return 'foot';
  }
  // Turn: two short bars on either side of the linkage, offset in depth, joined by one stroke.
  const short = bars.filter(l => len(l) < 1.6 * H && t(l.a) > -0.5 * H);
  for (const u of short) for (const v of short) {
    if (u === v || Math.abs(t(u.a) - t(v.a)) < 0.25 * H || Math.abs(t(u.a) - t(v.a)) > 1.6 * H) continue;
    const su = Math.sign(along(u.a) + along(u.b)), sv = Math.sign(along(v.a) + along(v.b));
    if (!su || su === sv) continue;
    const joined = ticks.some(k => [u, v].every(b => [b.a, b.b].some(e => [k.a, k.b].some(q => Math.hypot(q.x - e.x, q.y - e.y) < 0.35 * H))));
    if (joined) return 'turn';
  }
  return null;
}
function joinBars(bars, A, C, H) {
  const out = bars.map(l => ({a: {...l.a}, b: {...l.b}}));
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++) for (let j = i + 1; j < out.length && !merged; j++) {
      const u = out[i], v = out[j];
      if (Math.abs(u.a[C] - v.a[C]) > 0.1 * H) continue;
      const [u0, u1] = [Math.min(u.a[A], u.b[A]), Math.max(u.a[A], u.b[A])], [v0, v1] = [Math.min(v.a[A], v.b[A]), Math.max(v.a[A], v.b[A])];
      if (Math.abs(u1 - v0) > 0.1 * H && Math.abs(v1 - u0) > 0.1 * H) continue;
      const lo = Math.min(u0, v0), hi = Math.max(u1, v1), c = (u.a[C] + v.a[C]) / 2;
      out[i] = {a: {[A]: lo, [C]: c}, b: {[A]: hi, [C]: c}}; out.splice(j, 1); merged = true;
    }
  }
  return out;
}
const d0 = (k, ax) => ax === 'x' ? k.x : k.y, d1 = (k, ax) => ax === 'x' ? k.x + k.w : k.y + k.h;

function textActuator(d, blocks, textAt, H) {
  const r = 4 * H;
  const hit = re => blocks.some(b => { const q = textAt(b);
    return re.test(String(b.text).trim()) && q.x > d.box.x - r && q.x < d.box.x + d.box.w + r && q.y > d.box.y - r && q.y < d.box.y + d.box.h + r; });
  if (hit(KEY_TEXT)) return {kind: 'key', by: 'text'};
  if (hit(FOOT_TEXT)) return {kind: 'foot', by: 'text'};
  if (hit(CAM_TEXT)) return {kind: 'cam', by: 'text'};
  if (hit(WHEEL_TEXT)) return {kind: 'handwheel', by: 'text'};
  if (hit(PROX_TEXT)) return {kind: 'proximity', by: 'text'};
  if (hit(LEVER_TEXT)) return {kind: 'lever', by: 'text'};
  if (hit(CRANK_TEXT)) return {kind: 'crank', by: 'text'};
  if (hit(TOUCH_TEXT)) return {kind: 'touch', by: 'text'};
  if (hit(HANDLE_TEXT)) return {kind: 'removable', by: 'text'};
  return null;
}
