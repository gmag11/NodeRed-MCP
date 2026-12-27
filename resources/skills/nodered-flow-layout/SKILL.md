---
name: nodered-flow-layout
description: >-
  Comprehensive rules for positioning and arranging nodes in Node-RED flows.
  Covers canvas limits, clean and linear flows, debug node placement, vertical
  centering around branch points, horizontal spacing standards, comment
  placement, group spacing and membership, bounding-box calculations, and a
  final checklist. Use whenever creating, moving or rearranging nodes or groups.
tools:
  - refresh-staging
  - get-flows
  - get-flow-nodes
  - create-node
  - add-nodes-to-group
  - remove-nodes-from-group
  - update-group
  - update-node
  - import-flow
  - export-flow
  - render-staging
  - deploy
---

# Node-RED Flow Layout

Positioning rules extracted from real-world flow analysis. These ensure flows are readable, well-organized, and visually balanced. Use these rules when creating multi-node flows, adding groups, or rearranging existing flows.

> **Prerequisites:** Read `nodered-fundamentals` for core vocabulary. See `nodered-flow-builder` for node dimension tables and the `estimateNodeHeight()` formula.

---

## 📏 Canvas Limits and Free Space

The canvas measures **8000 × 8000 px**, with the origin at the top-left corner and a 20px grid. Node-RED accepts nodes outside it, but the user cannot reach them in the editor.

| Item | What `x`, `y` mean | Room it takes |
|------|--------------------|---------------|
| Node | Its **centre** | Half its width to each side, half its height above and below |
| Group | Its **top-left corner** | `w` to the right, `h` down |

So a node at x=7980 is already partly outside. Keep every node **and every group border** between 0 and 8000 on both axes.

### Before placing anything in an existing flow

1. Call `refresh-staging`, then `get-flow-nodes` until all its pages are read. Do not reuse positions read earlier.
2. List the rectangles in use: groups (`x`, `y`, `w`, `h`) and the nodes outside groups.
3. Work out the size of the new block, including its group border.
4. Pick a gap where it fits with 40px to spare on each side. Prefer one next to the flow it relates to.
5. If a row would pass the right edge, continue in a new row below. If nothing fits, use another flow tab.

### Check where `import-flow` puts the nodes

- With `targetFlowId`, nodes are **moved**: they go to the right of everything in the flow, and versions up to 1.2.0 do not check the canvas edge.
- Without it, nodes keep the `x`, `y` and `z` of the JSON. To add nodes at exact positions in an existing tab, omit `targetFlowId`, set `z` to the ID of the tab, use new unique IDs and set `conflictStrategy: "overwrite"`.
- `overwrite` replaces the **whole** node when the ID exists. Never send a partial node; use `update-node` to change some properties.

---

## 🧹 Keeping Flows Clean

1. **One group per function.** Each endpoint, schedule or task has its own group, with a name that says what it does.
2. **Linear, left to right.** The main path stays on one row. Errors and alternatives go in rows below. Avoid wires that run backwards, unless it is a real loop.
3. **No wires between groups.** If two groups share a node, the wires cross everything between them.
4. **Repeat simple nodes.** Give each branch its own `http response`, `debug`, log or metric node, next to where it is used. A repeated node is cheaper than a long wire.
5. **Share what should not be repeated.** For a node that holds credentials or a limited connection, such as an e-mail sender, make a small group with one `link in` followed by that node. Each flow that needs it ends in a `link out` to it.
6. **Do not replace every wire with links.** They hide the path of the message. Use them for shared services, not to tidy up a flow that can be made linear.

```
❌ Shared through long wires:
  [GET /a] → [process a] ───────────────┐
  [GET /b] → [process b] ─────────┐     │
                                  └──→ [http response]

✅ Each group is complete:
  ┌─ GET /a ───────────────────────────────┐
  │ [GET /a] → [process a] → [response]    │
  └────────────────────────────────────────┘
  ┌─ GET /b ───────────────────────────────┐
  │ [GET /b] → [process b] → [response]    │
  └────────────────────────────────────────┘

✅ One shared service, reached by links:
  ┌─ Sign up ─────────────────────────┐    ┌─ Send e-mail ────────────┐
  │ [compose] → [template] → [link ⇒] │    │ [⇒ link in] → [e-mail]   │
  └───────────────────────────────────┘    └──────────────────────────┘
```

**Before sharing a node**, check what else watches it. A `complete`, `catch` or `status` node with that node in its `scope` will now fire for every flow that uses it.

### Respect the user's work

- The user may be moving nodes in the editor at the same time. Call `refresh-staging` before each round of edits, and `deploy` soon after.
- Keep the positions the user has chosen. Move only what the task needs.
- Reorganizing must not change behavior: same code, same destinations. Compare an `export-flow` from before with one from after.
- Ask before deleting nodes, even if they look unused.

---

## 1️⃣ Debug Node Placement

Debug nodes can be placed **above** or **below** the node they monitor, never on the same horizontal row — unless they are the final terminal node of a branch.

| Scenario | Placement | ΔY | Example |
|----------|-----------|-----|---------|
| Intermediate debug | Above source node | −40px | `Alerts (y=540)` above `Alert (y=580)` |
| Intermediate debug | Below source node | +40px | `Out A (y=120)` below `Process A (y=80)` |
| Terminal debug (end of branch) | Same row as predecessor | +0px | Allowed only if no further nodes follow |

```
✅ CORRECT:
                    ┌→ [debug: Alerts]  (x+180, y−40)
  [function: Alert] ┴→ [function: Next]  (x+180, same y)

✅ CORRECT (terminal only):
  [function: Process A]──[debug: Out A]   (same y, end of branch)

❌ WRONG:
  [function: Alert]──[debug: Alerts]──[function: Next]   (debug inline in middle of chain)
```

Place an intermediate debug **in the next column** (Δx = +180 from its source), not on top of its source. The wire then runs forward instead of looping back.

**Rule of thumb:** Debug nodes are diagnostic tools. Place them where they don't interrupt the visual flow of the main processing chain. Above/below their source node keeps the main row clean.

---

## 2️⃣ Vertical Centering Around Branch Points

### Before a split (switch / multi-output)

Position the splitting node at the **vertical midpoint** of its output branches.

```javascript
/**
 * Calculate the Y position for a node that fans out to multiple branches.
 * @param {number[]} branchYValues - Y coordinates of each branch target
 * @returns {number} Centered Y coordinate
 */
function centerYForSplit(branchYValues) {
  const sum = branchYValues.reduce((a, b) => a + b, 0);
  return Math.round(sum / branchYValues.length);
}
```

```
Example: Route switch → 3 branches at y=80, y=220, y=400
  centerY = (80 + 220 + 400) / 3 = 233 → rounded to 220
  Route placed at y=220 ✓

Example: Threshold? switch → 2 branches at y=580, y=680
  centerY = (580 + 680) / 2 = 630 → rounded to 640
  Threshold? placed at y=640 ✓
```

### After a merge (join / link in)

Same principle — position the merged node at the vertical center of its input branches.

```
Branch A (y=200) ──┐
                    ├── [join: Merge] (centered y)
Branch B (y=300) ──┘

  centerY = (200 + 300) / 2 = 250
```

### General centering rule

Whenever N wires converge on or diverge from a single node, that node's Y should equal the **arithmetic mean** of the Y coordinates at the other ends of those wires.

---

## 3️⃣ Horizontal Spacing Standards

| Transition | ΔX | Use Case |
|------------|-----|----------|
| inject → function | **+170 to +190** | Starting a row |
| function → function | **+170 to +200** | Sequential processing |
| function/change → debug | **+180** | Next column, ±40px vertical |
| switch → branch node | **+240** | Crossing group boundaries |

```
Measured from real reference flows:
  Start(110) → Validate(290) → Route(480)     Δx = 180, 190
  Sanitize(300) → Enrich(470) → Validate(640)  Δx = 170, 170
```

### Long-name node adjustment

When a node has a name >25 characters, increase the horizontal gap:

```javascript
function spacingForNode(nodeName) {
  const baseSpacing = 180;
  if (nodeName.length > 25) {
    return baseSpacing + (nodeName.length - 25) * 8; // +8px per extra char
  }
  return baseSpacing;
}

// Examples:
spacingForNode("Process A")                        // → 180
spacingForNode("Handle Type C (extended)")         // → 180 + 2*8 = 196 → ~200
```

---

## 4️⃣ Comment Node Placement

| Comment refers to... | Placement | Position |
|----------------------|-----------|----------|
| **A group** | Inside that group | Top of group rectangle (y = group.y + margin) |
| **A single node** | Above the node | Directly above, Δy ≈ −30px |
| **A section (no group)** | Above the first node | Left-aligned with first node, above it |

```
✅ Comments inside groups:
  ┌─ Main Router ─────────────────────────────┐
  │ 🟢 Main Routing Flow — routes by category │  ← comment inside group
  │ [Start] → [Validate] → [Route]            │
  └───────────────────────────────────────────┘

✅ Comment above a single node:
  ⚠️ Alert Path — threshold ≥ 10        ← comment above node (Δy = −30)
  [function: Alert] → [debug: Alerts]
```

**When creating a group with a comment:**
1. Create the comment node first (at the group's intended top)
2. Create the group, including the comment in its `nodeIds`
3. Position functional nodes below the comment within the group

---

## 5️⃣ Group-to-Group Vertical Spacing

When stacking independent groups vertically, use the following spacing conventions:

| Relationship | Gap | Use |
|-------------|-----|-----|
| **Closely related** (branches of same switch) | ~40px | Branch A → Branch B → Branch C |
| **Loosely related** (same flow section) | ~80px | Branch C → Scheduled Pipeline |
| **Unrelated** (different flow section) | ~100px | Scheduled Pipeline → Manual ETL |

### Vertical Packing Formula

Calculate the gap based on what sits between rows:

```javascript
/**
 * Calculate vertical gap between consecutive rows.
 * @param {number} debugCount - Number of debug nodes between rows (0-2)
 * @param {boolean} hasComment - Whether next row starts with a comment
 * @param {string} relationship - 'same-group' | 'related' | 'unrelated'
 * @returns {number} Gap in pixels
 */
function verticalGap(debugCount = 0, hasComment = true, relationship = 'related') {
  const baseGaps = { 'same-group': 40, 'related': 60, 'unrelated': 80 };
  const debugOverhead = debugCount * 20;   // each debug adds half its offset
  const commentOverhead = hasComment ? 10 : 0;
  return baseGaps[relationship] + debugOverhead + commentOverhead;
}

// Examples:
verticalGap(0, true, 'same-group')   // → 50  (comment overhead inside group)
verticalGap(1, false, 'related')     // → 80  (one debug between related groups)
verticalGap(0, true, 'unrelated')    // → 90  (comment to unrelated section)
```

```
Measured from compact layout:

Group A bottom (y + h):  ~310
  ↓  +80px (related sections with debug overhead)
Group B top (y):          ~390

Group B bottom:           ~440
  ↓  +100px (unrelated sections)
Group C top:              ~540
```

---

## 6️⃣ Group Bounding Box Calculation

Node coordinates are centres, so the box must add **half the size of the outer nodes** plus the 25px margin the editor uses. A smaller box cuts through the nodes.

```javascript
/**
 * Calculate the box of a group from its member nodes.
 * estimateNodeWidth() and estimateNodeHeight() are in nodered-flow-builder.
 * @param {Array<{x: number, y: number, label: string, outputs: number}>} members
 * @returns {{x: number, y: number, w: number, h: number}}
 */
function calculateGroupBounds(members) {
  const MARGIN = 25;
  const halfW = n => estimateNodeWidth(n.label) / 2;
  const halfH = n => estimateNodeHeight(n.outputs) / 2;

  const left   = Math.min(...members.map(n => n.x - halfW(n))) - MARGIN;
  const right  = Math.max(...members.map(n => n.x + halfW(n))) + MARGIN;
  const top    = Math.min(...members.map(n => n.y - halfH(n))) - MARGIN;
  const bottom = Math.max(...members.map(n => n.y + halfH(n))) + MARGIN;

  return { x: left, y: top, w: right - left, h: bottom - top };
}

// Example: "Start" at (120, 80) and "Process" at (300, 80), both 160 × 40
//   → { x: 15, y: 35, w: 390, h: 90 }
```

Comments are members too: include them in the list. `label` is the name of the node, or its type if it has no name.

### How the group tools behave

| Tool | What to know |
|------|--------------|
| `add-nodes-to-group` | Returns the resulting `boundingBox`. Versions up to 1.2.0 compute it from node centres and also **shrink existing groups**: restore the box with `update-group`. |
| `update-group` | Changes the box only. The nodes stay where they are, so move each one with `update-node`. |
| `delete-node` | Versions up to 1.2.0 leave the deleted ID in the `nodes` of its group and in the `links` of link nodes. Remove it with `update-group` and `update-node`. |

### Membership

Being inside the box does not make a node a member. Every node of the flow must have `g` set to the group ID **and** appear in the `nodes` list of the group. Otherwise it stays behind when the user moves the group. `add-nodes-to-group` sets both.

A nested group works the same way: the inner group has `g`, and its ID is in the `nodes` of the outer one. After enlarging the inner group, check that the outer one still encloses it.

---

## 7️⃣ Compact Layout Principles

These principles produce tighter, more readable flows than the baseline rules alone. Apply after the basic positioning rules above.

### 7.1 Column Grid System

Align every node to a shared set of X columns. Nodes of the same functional role share the same column regardless of which chain they belong to. This creates a grid that is easier to scan and reduces total width.

| Column | X    | Node types                                    |
|--------|------|-----------------------------------------------|
| C0     |  120 | `inject`, `http in`, `comment`                |
| C1     |  300 | `function` (Δx = 180 from C0)                 |
| C2     |  480 | `http response`, `template`, `debug` (mid-chain) |
| C3     |  660 | `http response` (extended chain, Δx = 180 from C2) |
| C4     |  840 | `change`, `switch` (branch processing, Δx = 240 from C3) |
| C5     | 1020 | `debug` (terminal, end of branch, Δx = 180 from C4) |

```
Column alignment example (top-down view):

 C0 (120)    C1 (300)    C2 (480)    C3 (660)    C4 (780)    C5 (1000)
 ──────────────────────────────────────────────────────────────────────
 [HTTP In] → [Function] → [Response]                          [Debug]  ← status chain
 [HTTP In] → [Function] → [Template] → [Response]                      ← health chain
 [Inject ] → [Function] → [Debug]                                       ← test chain
 [Comment]              [Switch  ] → [Change]              → [Debug]    ← alert chain
                                 ↘ [Change]              → [Debug]
                                 ↘ [Delay ]              → [Debug]
```

### 7.2 Switch Bridge Placement

When a switch node bridges two groups (source group → switch → target group with branches), position it close to its source, not centered among its branches:

```javascript
/**
 * Y for a switch bridging between groups.
 * @param {number} sourceY - Y of the upstream node
 * @param {number[]} branchYValues - Y coordinates of branch targets
 * @returns {number} Switch Y position
 */
function switchBridgeY(sourceY, branchYValues) {
  const minBranch = Math.min(...branchYValues);
  // Hug the top of the branches, but don't go above source + 40
  return Math.max(sourceY + 40, minBranch - 20);
}

// Example: source at y=80, branches at [560, 660, 780]
//   max(80+40, 560-20) = max(120, 540) = 540
//   switch at y=540 ✓ (close to source, near top of branches)
```

| Rule | Old (center) | New (bridge) |
|------|-------------|--------------|
| Switch Y | avg(branches) → 660 | max(source+40, min(branch)-20) → 540 |
| Visual effect | Switch floats mid-group | Switch hugs top, wire shorter |

### 7.3 Debug-on-Response

When a debug node shares its X column with an `http response` or terminal node, place it **above the response**, offset vertically by −40px, rather than above the source function. With less than 40px the two nodes overlap:

```
❌ Debug on function:               ✅ Debug on response:
[Func]──[Resp]                      [Func]──[Resp]
[Debug] (y-40, above Func)              [Debug] (y-40, shares X with Resp)
```

```javascript
function debugY(sourceNode, sameColumnNode) {
  // If debug shares X with a terminal node, attach to terminal
  if (sameColumnNode && isTerminal(sameColumnNode)) {
    return sameColumnNode.y - 40;
  }
  // Otherwise, standard ±40px from source
  return sourceNode.y - 40;
}
```

### 7.4 Tight Group Boxing

The box from section 6 is already the tightest one that does not cut the nodes. Do not reduce its margin to save space; remove empty rows or columns instead.

### 7.5 Row Height Budget

Each functional row uses approximately **60px** (40px node + 20px clearance). When planning vertical layout, count rows:

```
Row budget = (numberOfRows * 60) + (numberOfInterRowGaps * avgGapSize)

Example: 4 rows with 3 gaps
  Rows:   4 × 60 = 240px
  Gaps:   (50 + 80 + 90) = 220px
  Total:  460px vertical footprint
```

---

## ✅ Layout Checklist

Run it on the staged flow before `deploy`, and again after deploying and calling `refresh-staging`. Use `get-flow-nodes` or `export-flow` for the data and `render-staging` with `format: "svg"` for a general view. The render draws every node with the same size, so rely on the calculated sizes to detect overlaps.

- [ ] Every node and group border is inside the canvas
- [ ] No node overlaps another node, and no group overlaps another one (except nested groups)
- [ ] Every node of the flow is in its group: `g` and `nodes` agree
- [ ] Every group box encloses its members
- [ ] No wires between different groups
- [ ] No `nodes`, `links`, `scope` or `wires` entry points to a deleted node
- [ ] Nodes that were only moved have the same code and the same destinations
- [ ] Nothing the user had placed has moved without need

---

## 🎯 Quick Reference Card

| Rule | Key Value |
|------|-----------|
| Horizontal spacing (node→node) | **170–190px** |
| Horizontal spacing (long names >25 chars) | **+8px per extra char** |
| Canvas size | **8000 × 8000**, group borders included |
| Debug offset from parent | **+180px** horizontal, **±40px** vertical |
| Debug on terminal node | **−40px** from terminal Y |
| Debug terminal inline | Same row allowed |
| Comment above single node | **Δy = −30px** |
| Comment inside group | At group top, counted as a member |
| Branch point centering | **Average** of branch Y values |
| Switch bridging groups | **max(src+40, min(branch)−20)** |
| Unrelated group gap | **~100px** |
| Related group (same section) gap | **~80px** |
| Same-group row gap | **~50px** |
| First node position | **(x=120, y=80)** in an empty flow, a free gap otherwise |
| Node width (standard) | **160px** |
| Node height (standard) | **40px** (1-3 outs), **60px** (4-6 outs) |
| Group border | Half the node size **+ 25px** |
| Row height budget | **60px** per row (node + clearance) |

---

## 🔗 Related Skills

- **`nodered-flow-builder`** — Node dimension tables, `estimateNodeHeight()` formula, and basic positioning grid. Always consult before placing nodes.
- **`nodered-fundamentals`** — Core vocabulary: nodes, flows, wires, groups.
