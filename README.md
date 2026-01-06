# 3D Gradient Cube Tool

A real-time 3D gradient visualization tool with spline-controlled color gradients on X, Y, and Z axes. Designed for creative coding, live performance, and audio-visual synthesis workflows.

![3D Gradient Cube](https://img.shields.io/badge/React-Component-blue)

## Features

- **3D cube visualization** with rotatable viewport
- **Spline curve editors** for X, Y, and Z axis gradients
- **64-color palette** (8×8) for node color selection
- **Catmull-Rom spline interpolation** with adjustable tension per node
- **Depth of field (bokeh)** effect simulation
- **OSC / Max API integration** for external control
- **Keyboard shortcuts** for performance use

## Controls

### GUI Controls

| Parameter | Range | Description |
|-----------|-------|-------------|
| Density | 4–40 | Grid resolution (points per axis) |
| Point Size | 2–40 | Sphere radius |
| Opacity | 10–100% | Global transparency |
| Zoom | 0.5–3× | Camera zoom |
| Bokeh | 0–100% | Depth of field blur |
| Rotation X | -π to π | Camera X rotation |
| Rotation Y | -π to π | Camera Y rotation |

### Spline Editor

- **Double-click** on curve area to add a control point
- **Drag nodes** to reshape the curve
- **Double-click a node** to open color palette
- **Tension slider** adjusts curve sharpness at selected node
- **Delete button** removes selected middle nodes

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `G` | Toggle GUI visibility |

## OSC / Max API

All parameters (except spline curves) can be controlled via OSC messages or Max/MSP.

### Available Addresses

```
/density [4-40]         Grid resolution
/pointSize [2-40]       Sphere size
/opacity [0.1-1]        Transparency
/zoom [0.5-3]           Camera zoom
/bokeh [0-1]            Depth of field
/rotationX [float]      Camera X rotation (radians)
/rotationY [float]      Camera Y rotation (radians)
/showGUI [0/1]          Show/hide GUI
/toggleGUI              Toggle GUI visibility
/reset                  Reset all parameters
```

### Usage in Max/MSP [jweb]

```max
[message script window.oscMessage('/density', 20)]
```

### Usage via postMessage (iframe embedding)

```javascript
window.postMessage({ address: '/density', value: 20 }, '*')
```

### Direct JavaScript API

```javascript
window.oscMessage('/rotationY', 1.5)
window.oscMessage('/bokeh', 0.6)
window.oscMessage('/toggleGUI')
```

## How It Works

### Color Blending

Each point in the cube samples three spline curves:

1. **X curve** — controls color gradient along X axis
2. **Y curve** — controls color gradient along Y axis  
3. **Z curve** — controls color gradient along Z axis

The final color at each point is a weighted blend of all three axis colors, where the spline Y-value determines the blend weight for that axis.

### Spline Interpolation

Curves use Catmull-Rom splines converted to Bezier segments, ensuring smooth curves that pass through all control points. The tension parameter (0–1) adjusts how sharply the curve bends at each node.

### Bokeh Effect

Simulates depth of field by:
- Keeping front-most points sharp (focal plane)
- Increasing point size for distant points (circle of confusion)
- Reducing opacity for out-of-focus points

## Installation

This is a React component. Import and use directly:

```jsx
import GradientTool from './gradient-tool.jsx'

function App() {
  return <GradientTool />
}
```

### Dependencies

- React 18+
- Tailwind CSS (for styling)

## Use Cases

- **Live visuals** — Control via OSC from Ableton, Max/MSP, TouchDesigner
- **Audio-reactive graphics** — Map audio parameters to cube rotation, bokeh, colors
- **Gradient design** — Explore 3D color spaces interactively
- **Installation art** — Embed in fullscreen with GUI hidden

## License

MIT
