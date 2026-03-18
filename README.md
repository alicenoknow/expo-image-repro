# expo-image `contentPosition` sub-pixel gap repro

Reproduces a white line visible at the anchor edge when using `contentPosition` with `contentFit="cover"` on iOS.

## How to run

```bash
npm install
npx expo run:ios
```

Tested on **iPhone 14 Plus simulator** (390 × 926pt, @3x).

---

## What you see

A white horizontal line (~0.5pt) at the very top of the screen where the image does not reach the container edge, despite `contentPosition="top center"` being set.

The repro image (`assets/repro_bg.png`) is a solid dark color (1000 × 2375px) specifically chosen to trigger the bug — see the calculation below.

---

## Root cause: full chain of calculations

### 1. `idealSize` — cover scaling

When the image finishes loading, `ImageView.swift` computes the ideal rendered size:

```swift
// ImageView.swift
imageIdealSize = idealSize(
  contentPixelSize: image.size * image.scale,  // 1000 × 2375 px
  containerSize: frame.size,                   // 390 × 926 pt
  contentFit: .cover
).rounded(.up)
```

`idealSize` for `.cover` uses the **larger** scale ratio so the image fills both dimensions:

```
aspectRatio = max(containerW / imageW,  containerH / imageH)
            = max(390 / 1000,           926 / 2375)
            = max(0.390,                0.38989...)
            = 0.390

idealW = 1000 × 0.390 = 390.00 pt
idealH = 2375 × 0.390 = 926.25 pt
```

`.rounded(.up)` overshoots the fractional height:

```
imageIdealSize = (390 pt, 927 pt)   ← 927 > container height 926 by 1 pt
```

### 2. `ContentPosition.offsetY` — computing the frame delta

`applyContentPosition` is called with `contentSize=(390, 927)` and `containerSize=(390, 926)`:

```swift
// ContentPosition.swift
func offsetY(contentHeight: Double, containerHeight: Double) -> Double {
  let diff = containerHeight - contentHeight  // 926 - 927 = -1

  if let topDistance = distance(from: top) {  // top: 0  →  topDistance = 0.0
    return -diff / 2 + topDistance            // -(-1)/2 + 0 = 0.5
  }
  ...
}
```

The formula `−diff/2 + topDistance` is designed as a **delta from the natural centered position**:

```
centeredOrigin.y = diff / 2 = (926 - 927) / 2 = −0.5 pt
offset.y         = −diff / 2 + 0 = +0.5 pt

expected finalOrigin.y = centeredOrigin.y + offset.y = −0.5 + 0.5 = 0  ✓
```

When interpreted correctly, the image top lands exactly at `y = 0`. No gap.

### 3. `applyContentPosition` — the bug

The existing code treats the formula output as an **absolute origin** instead of a delta:

```swift
// ImageView.swift  (buggy)
sdImageView.layer.frame.origin = offset   // sets y = 0.5  ← delta used as absolute
```

`sdImageView` has `autoresizingMask = [.flexibleWidth, .flexibleHeight]`, so its frame is always `containerSize` (926 pt tall). Setting `frame.origin.y = 0.5` moves the entire view down:

```
y = 0.0  ┌──────────────────┐  container top
         │  WHITE GAP 0.5pt │  ← sdImageView hasn't started yet
y = 0.5  ├──────────────────┤  ← sdImageView origin  (image starts here)
         │                  │
         │   dark image     │
         │                  │
y = 926  └──────────────────┘  container bottom (sdImageView clipped here)
y = 926.5                      sdImageView bottom (0.5pt clipped)
```

The `−diff/2` centering correction in the formula has nothing to cancel because `sdImageView` was never actually centered — it fills the container via `autoresizingMask`. The correction becomes a pure spurious offset.

In **New Architecture** mode React Native attaches a mask to `sdImageView` and the code compensates:

```swift
sdImageView.layer.mask?.frame.origin = CGPoint(x: -offset.x, y: -offset.y)
```

This shifts the mask up to cover `y = 0 → 926` in parent coordinates, which prevents any image overflow from filling the gap. The white line is locked in.

### 4. The fix

Size `sdImageView` to `imageIdealSize` and apply the offset as a **delta on top of the explicit centered origin**:

```swift
// ImageView.swift  (fixed)
let centeredOrigin = CGPoint(
  x: (containerSize.width  - contentSize.width)  / 2,   // (390−390)/2 =  0
  y: (containerSize.height - contentSize.height) / 2    // (926−927)/2 = −0.5
)
let finalOrigin = CGPoint(
  x: centeredOrigin.x + offset.x,   //  0   + 0   = 0
  y: centeredOrigin.y + offset.y    // −0.5 + 0.5 = 0  ✓
)
sdImageView.layer.frame = CGRect(origin: finalOrigin, size: contentSize)
```

Now the `−diff/2` in the formula genuinely cancels `centeredOrigin`, and the image's top edge lands at `y = 0` in the container with no gap. Sizing `sdImageView` to `contentSize` (rather than `containerSize`) ensures the image fills the frame exactly with no additional UIKit `scaleAspectFill` centering on top.

The mask frame is updated accordingly:

```swift
sdImageView.layer.mask?.frame = CGRect(
  origin: CGPoint(x: -finalOrigin.x, y: -finalOrigin.y),
  size: containerSize
)
```

### Summary table

| value | before fix | after fix |
|---|---|---|
| `imageIdealSize.height` | 927 pt (`.rounded(.up)`) | 927 pt (unchanged) |
| `diff` | −1 | −1 |
| `offset.y` (formula output) | +0.5 | +0.5 |
| `centeredOrigin.y` | not computed | −0.5 |
| `sdImageView.frame.origin.y` | 0.5 ← **bug** | 0.0 ✓ |
| `sdImageView.frame.height` | 926 pt (containerSize) | 927 pt (contentSize) |
| white gap at top | visible | gone |
