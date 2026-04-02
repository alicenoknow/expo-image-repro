# expo-image `contentPosition` sub-pixel gap repro

White line visible at the top edge when using `contentPosition="top center"` with `contentFit="cover"` on iOS.

<img src="assets/Screenshot%202026-03-18%20at%2019.19.49.png" alt="White line gap at top edge" width="50%" />

## Run

```bash
npm install
npx expo run:ios
```

Tested on **iPhone 14 Plus** (390 × 926 pt, @3x). The repro image is a solid dark 1000 × 2375 px PNG chosen to trigger the bug.

---

## Why it happens

**Step 1 `idealSize` rounds up**

Cover scaling produces a fractional height which `.rounded(.up)` overshoots:
```
aspectRatio = max(390/1000, 926/2375) = 0.390
idealHeight = 2375 × 0.390 = 926.25 → .rounded(.up) → 927 pt
diff = containerHeight − idealHeight = 926 − 927 = −1
```

**Step 2 `ContentPosition` formula computes a delta**

The formula returns a *delta from the centered position*, not an absolute origin:
```
offset.y = −diff/2 + topDistance = +0.5 + 0 = 0.5
```
