Current CI failure:

1.   [chromium] › tests/e2e/mobile.spec.ts:173:1 › secondary touch button lays a mine and detonates it on the next press

    Error: expect(received).toEqual(expected) // deep equality

    - Expected  -  1
    + Received  + 15

    - Array []
    + Array [
    +   Object {
    +     "age": 0.025,
    +     "armLeft": 0.37499999999999994,
    +     "dead": false,
    +     "faction": "player",
    +     "fuseLeft": 8.975000000000001,
    +     "id": 1,
    +     "owner": "p1",
    +     "state": "arming",
    +     "warnLeft": 0,
    +     "x": 180,
    +     "y": 450,
    +   },
    + ]

      203 |   await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      204 |   const detonated = await ticks(page);
    > 205 |   expect(detonated.mines.filter((mine) => !mine.dead)).toEqual([]);
          |                                                        ^
      206 |   await session.detach();
      207 |   expect(errors).toEqual([]);
      208 | });
        at /home/runner/work/toybox-tanks/toybox-tanks/tests/e2e/mobile.spec.ts:205:56

    attachment #1: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results/e2e/e2e-mobile-secondary-touch-cd5d8-onates-it-on-the-next-press-chromium/test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    attachment #2: video (video/webm) ──────────────────────────────────────────────────────────────
    test-results/e2e/e2e-mobile-secondary-touch-cd5d8-onates-it-on-the-next-press-chromium/video.webm
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results/e2e/e2e-mobile-secondary-touch-cd5d8-onates-it-on-the-next-press-chromium/error-context.md

    attachment #4: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/e2e/e2e-mobile-secondary-touch-cd5d8-onates-it-on-the-next-press-chromium/trace.zip
    Usage:

        npx playwright show-trace test-results/e2e/e2e-mobile-secondary-touch-cd5d8-onates-it-on-the-next-press-chromium/trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

1 failed
[chromium] › tests/e2e/mobile.spec.ts:173:1 › secondary touch button lays a mine and detonates it on the next press
128 passed (2.1m)
---

I want production code to be updated to allow this old mine behaviour again, changing that was a misunderstanding. so unlimited number of mines allowed, yet only one active mine at a time. the mine self-destructs (by explosion, causing damage as regular) after 20 seconds (not 9 as it is currently) and they can be remotely detonated by pressing mine button again. their splash damage radius should also be increased and they should instantly destroy cork in close proximity while "just" damaging it if rather to the edges of the blast radius. as all enemy and player vehicles have just 1 HP all in that radius will be destroyed.
