# Design

## Decisions

### D1. One skill for projects and palette updates

They meet in the same task: updating a module leaves the project dependencies outdated, and correcting them has to be committed.

### D2. Workflows, not a reference

The parameters are already in the description of each tool. The skill has what they cannot say: order, approvals and what to do after a refusal.

### D3. Refusals are final

The model is told to explain a refusal and stop. Every refusal has a cause that only the user can solve in the editor.

## Risks / Trade-offs

- **The skill can fall behind the tools.** → A test compares the tools, parameters and states that it names with the real ones.
