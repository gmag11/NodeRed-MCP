# Proposal

## Why

Version 1.3.0 added tools for projects, git and palette updates. Each one describes itself, but nothing tells the model the order of the steps, when to stop and ask, or that "staging" means two different things.

## What Changes

- New skill **`nodered-projects`**: where a change can be, how to save it in git, how to review a large diff, how to update a module, and what to do when a tool refuses.
- `nodered-fundamentals` names the two new palette tools and points to the skill.
- A test checks that the tools named in the skill exist.

## Capabilities

### New Capabilities

- `skill-nodered-projects`: guidance for projects, git and palette updates.

### Modified Capabilities

None.

## Impact

Only Markdown and tests. No change in the tools.
