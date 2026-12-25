# Dream Board Test Documentation

## File

`e2e/dreamboard.spec.ts`

The pictures come from a mocked `GET /photos`; no test reaches ImageKit.

## Dream Board - Full size

| Test | Checks |
| --- | --- |
| should turn to another picture with a swipe | A touch drag left shows the next picture, right the one before |
| should stay on a tap, a scroll or a mouse drag | Short, mostly vertical and mouse drags change nothing |
| should turn with the arrows | "Next picture" shows the next one |
