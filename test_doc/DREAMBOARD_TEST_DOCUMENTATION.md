# Dream Board Test Documentation

## File

`e2e/dreamboard.spec.ts`

The pictures come from mocked `/photos` routes; no test reaches ImageKit.

## Dream Board - Full size

| Test | Checks |
| --- | --- |
| should turn to another picture with a swipe | A touch drag left shows the next picture, right the one before |
| should stay on a tap, a scroll or a mouse drag | Short, mostly vertical and mouse drags change nothing |
| should turn with the arrows | "Next picture" shows the next one |
| should turn with the left and right arrow keys | Each key turns one picture, round the ends, also with the goal list focused; nothing is saved |
| should turn with the up and down arrow keys | Up shows the picture before, down the next; with the goal list focused they don't turn |
| should show only the picture and its goal, and close on a click | No text field and no button but the two arrows; a click on the picture closes it |

## Dream Board - Edit mode

| Test | Checks |
| --- | --- |
| should start and stop with the pencil | Grips and bins show only in edit mode, where a picture doesn't open |
| should move a picture by its grip | A drag to the third place saves once, with that place's priority |
| should move a picture with the keyboard | Space, up, Space moves it one place earlier |
| should ask before deleting a picture | Cancel deletes nothing; Delete takes it off the board |

## Dream Board - In Goals

| Test | Checks |
| --- | --- |
| should show all of a goal's pictures in the same grid | Both pictures on their goal's card, none on the other goal's |
