# Design

## Context

Node-RED stores the centre of a node (`x`, `y`) and the top-left corner of a group. Node sizes are not in the flow JSON: the editor measures the label with the browser font.

## Decisions

### Estimate node sizes, rounding up
Width is `7px * characters + 50px`, in 20px steps, with a minimum of 100px. Height is `15px * outputs`, with a minimum of 30px. The editor adjusts the box of a group when it draws it, so a box that is slightly too large is harmless, while a small one cuts nodes.

Link in/out nodes are 30px wide unless their label is shown (`l: true`).

### Never shrink an existing box
The size of a group may be deliberate, for instance to leave room. The new box is the union of the current one and the one its members need. To make it smaller, use `update-group`.

### Search for a gap only when the right side does not fit
Placing imported nodes on the right is the documented behaviour, so it is kept whenever possible. Otherwise the canvas is scanned from the top-left corner in 40px steps, skipping past each obstacle. The search covers existing nodes and groups.

### Fail when there is no gap
Nodes outside the canvas cannot be selected in the editor. An error that suggests another flow is more useful than an import that appears to work.

## Risks

- An import that used to succeed off-canvas now fails if the flow has no room. This is intended, and the staging store is left unchanged.
