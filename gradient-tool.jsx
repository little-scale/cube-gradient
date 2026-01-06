import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';

// Standard 64-color palette (8x8)
const PALETTE = [
  // Row 1: Reds to oranges
  '#FF0000', '#FF3300', '#FF6600', '#FF9900', '#FFCC00', '#FFFF00', '#CCFF00', '#99FF00',
  // Row 2: Greens
  '#66FF00', '#33FF00', '#00FF00', '#00FF33', '#00FF66', '#00FF99', '#00FFCC', '#00FFFF',
  // Row 3: Cyans to blues
  '#00CCFF', '#0099FF', '#0066FF', '#0033FF', '#0000FF', '#3300FF', '#6600FF', '#9900FF',
  // Row 4: Purples to magentas
  '#CC00FF', '#FF00FF', '#FF00CC', '#FF0099', '#FF0066', '#FF0033', '#CC0000', '#990000',
  // Row 5: Dark variants
  '#660000', '#663300', '#666600', '#336600', '#006600', '#006633', '#006666', '#003366',
  // Row 6: More darks
  '#000066', '#330066', '#660066', '#660033', '#333333', '#444444', '#555555', '#666666',
  // Row 7: Grays and pastels
  '#777777', '#888888', '#999999', '#AAAAAA', '#BBBBBB', '#CCCCCC', '#DDDDDD', '#EEEEEE',
  // Row 8: White and pastels
  '#FFFFFF', '#FFCCCC', '#FFCC99', '#FFFF99', '#CCFFCC', '#CCFFFF', '#CCCCFF', '#FFCCFF',
];

// Cubic bezier interpolation for smooth splines
function cubicBezier(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  return mt3 * p0 + 3 * mt2 * t * p1 + 3 * mt * t2 * p2 + t3 * p3;
}

// Catmull-Rom to Bezier conversion for smooth splines through points
function catmullRomToBezier(p0, p1, p2, p3, tension = 0.5) {
  return {
    p0: p1,
    p1: { x: p1.x + (p2.x - p0.x) * tension / 3, y: p1.y + (p2.y - p0.y) * tension / 3 },
    p2: { x: p2.x - (p3.x - p1.x) * tension / 3, y: p2.y - (p3.y - p1.y) * tension / 3 },
    p3: p2
  };
}

// Evaluate spline at position t (0-1)
function evaluateSpline(nodes, t) {
  if (nodes.length < 2) return nodes[0]?.y ?? 0.5;
  
  // Find which segment we're in
  const segmentCount = nodes.length - 1;
  const scaledT = t * segmentCount;
  const segmentIndex = Math.min(Math.floor(scaledT), segmentCount - 1);
  const localT = scaledT - segmentIndex;
  
  // Get surrounding points for Catmull-Rom
  const p0 = nodes[Math.max(0, segmentIndex - 1)];
  const p1 = nodes[segmentIndex];
  const p2 = nodes[segmentIndex + 1];
  const p3 = nodes[Math.min(nodes.length - 1, segmentIndex + 2)];
  
  // Convert to bezier and evaluate
  const tension = (p1.tension + p2.tension) / 2;
  const bez = catmullRomToBezier(p0, p1, p2, p3, tension);
  
  return cubicBezier(bez.p0.y, bez.p1.y, bez.p2.y, bez.p3.y, localT);
}

// Parse hex color to RGB
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
}

// RGB to hex
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => {
    const hex = Math.round(Math.max(0, Math.min(255, x))).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

// Interpolate between two colors
function lerpColor(color1, color2, t) {
  const c1 = hexToRgb(color1);
  const c2 = hexToRgb(color2);
  return rgbToHex(
    c1.r + (c2.r - c1.r) * t,
    c1.g + (c2.g - c1.g) * t,
    c1.b + (c2.b - c1.b) * t
  );
}

// Color Palette Component
function ColorPalette({ onSelect, selectedColor }) {
  return (
    <div className="grid grid-cols-8 gap-0.5 p-2 bg-gray-900 rounded-lg">
      {PALETTE.map((color, i) => (
        <button
          key={i}
          className={`w-6 h-6 rounded-sm border-2 transition-transform hover:scale-110 ${
            selectedColor === color ? 'border-white scale-110' : 'border-transparent'
          }`}
          style={{ backgroundColor: color }}
          onClick={() => onSelect(color)}
        />
      ))}
    </div>
  );
}

// Spline Editor Component
function SplineEditor({ nodes, setNodes, startColor, endColor, label, axis }) {
  const svgRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [showPalette, setShowPalette] = useState(null);
  
  const width = 280;
  const height = 200;
  const padding = 20;
  
  const toScreen = (node) => ({
    x: padding + node.x * (width - 2 * padding),
    y: height - padding - node.y * (height - 2 * padding)
  });
  
  const fromScreen = (x, y) => ({
    x: Math.max(0, Math.min(1, (x - padding) / (width - 2 * padding))),
    y: Math.max(0, Math.min(1, (height - padding - y) / (height - 2 * padding)))
  });
  
  const handleMouseDown = (e, index) => {
    e.stopPropagation();
    setSelectedNode(index);
    setDragging(true);
  };
  
  const handleMouseMove = useCallback((e) => {
    if (!dragging || selectedNode === null) return;
    
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pos = fromScreen(x, y);
    
    setNodes(prev => {
      const newNodes = [...prev];
      // First and last nodes can only move on Y axis
      if (selectedNode === 0) {
        newNodes[0] = { ...newNodes[0], y: pos.y };
      } else if (selectedNode === prev.length - 1) {
        newNodes[selectedNode] = { ...newNodes[selectedNode], y: pos.y };
      } else {
        // Middle nodes can move freely but stay between neighbors
        const minX = newNodes[selectedNode - 1].x + 0.01;
        const maxX = newNodes[selectedNode + 1].x - 0.01;
        newNodes[selectedNode] = {
          ...newNodes[selectedNode],
          x: Math.max(minX, Math.min(maxX, pos.x)),
          y: pos.y
        };
      }
      return newNodes;
    });
  }, [dragging, selectedNode, setNodes]);
  
  const handleMouseUp = useCallback(() => {
    setDragging(false);
  }, []);
  
  useEffect(() => {
    if (dragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [dragging, handleMouseMove, handleMouseUp]);
  
  const handleDoubleClick = (e) => {
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pos = fromScreen(x, y);
    
    // Find where to insert new node
    let insertIndex = 1;
    for (let i = 0; i < nodes.length - 1; i++) {
      if (pos.x > nodes[i].x && pos.x < nodes[i + 1].x) {
        insertIndex = i + 1;
        break;
      }
    }
    
    const newNode = {
      x: pos.x,
      y: pos.y,
      tension: 0.5,
      color: lerpColor(startColor, endColor, pos.x)
    };
    
    setNodes(prev => [
      ...prev.slice(0, insertIndex),
      newNode,
      ...prev.slice(insertIndex)
    ]);
    setSelectedNode(insertIndex);
  };
  
  const handleDeleteNode = () => {
    if (selectedNode !== null && selectedNode !== 0 && selectedNode !== nodes.length - 1) {
      setNodes(prev => prev.filter((_, i) => i !== selectedNode));
      setSelectedNode(null);
    }
  };
  
  const handleTensionChange = (value) => {
    if (selectedNode !== null) {
      setNodes(prev => {
        const newNodes = [...prev];
        newNodes[selectedNode] = { ...newNodes[selectedNode], tension: value };
        return newNodes;
      });
    }
  };
  
  const handleColorSelect = (color) => {
    if (showPalette !== null) {
      setNodes(prev => {
        const newNodes = [...prev];
        newNodes[showPalette] = { ...newNodes[showPalette], color };
        return newNodes;
      });
      setShowPalette(null);
    }
  };
  
  // Generate spline path
  const generatePath = () => {
    if (nodes.length < 2) return '';
    
    const points = [];
    const steps = 50;
    
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = evaluateSpline(nodes, t);
      const screenPos = toScreen({ x: t, y });
      points.push(`${i === 0 ? 'M' : 'L'} ${screenPos.x} ${screenPos.y}`);
    }
    
    return points.join(' ');
  };
  
  // Generate gradient preview
  const gradientId = `gradient-${axis}`;
  const gradientStops = useMemo(() => {
    const stops = [];
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      // Find colors at this position
      let color = startColor;
      for (let j = 0; j < nodes.length - 1; j++) {
        if (t >= nodes[j].x && t <= nodes[j + 1].x) {
          const localT = (t - nodes[j].x) / (nodes[j + 1].x - nodes[j].x);
          color = lerpColor(nodes[j].color, nodes[j + 1].color, localT);
          break;
        }
      }
      stops.push({ offset: `${t * 100}%`, color });
    }
    return stops;
  }, [nodes, startColor]);
  
  const axisColors = {
    x: { bg: 'bg-red-900/30', border: 'border-red-500', text: 'text-red-400' },
    y: { bg: 'bg-green-900/30', border: 'border-green-500', text: 'text-green-400' },
    z: { bg: 'bg-blue-900/30', border: 'border-blue-500', text: 'text-blue-400' }
  };
  
  return (
    <div className={`${axisColors[axis].bg} rounded-lg p-3 border ${axisColors[axis].border}`}>
      <div className="flex justify-between items-center mb-2">
        <span className={`font-bold ${axisColors[axis].text}`}>{label}</span>
        <div className="flex gap-2">
          {selectedNode !== null && selectedNode !== 0 && selectedNode !== nodes.length - 1 && (
            <button
              onClick={handleDeleteNode}
              className="px-2 py-1 bg-red-600 hover:bg-red-500 rounded text-xs"
            >
              Delete
            </button>
          )}
        </div>
      </div>
      
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="bg-gray-900 rounded cursor-crosshair"
        onDoubleClick={handleDoubleClick}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            {gradientStops.map((stop, i) => (
              <stop key={i} offset={stop.offset} stopColor={stop.color} />
            ))}
          </linearGradient>
        </defs>
        
        {/* Grid */}
        {[0.25, 0.5, 0.75].map(v => (
          <React.Fragment key={v}>
            <line
              x1={padding + v * (width - 2 * padding)}
              y1={padding}
              x2={padding + v * (width - 2 * padding)}
              y2={height - padding}
              stroke="#333"
              strokeDasharray="2,2"
            />
            <line
              x1={padding}
              y1={height - padding - v * (height - 2 * padding)}
              x2={width - padding}
              y2={height - padding - v * (height - 2 * padding)}
              stroke="#333"
              strokeDasharray="2,2"
            />
          </React.Fragment>
        ))}
        
        {/* Gradient preview bar */}
        <rect
          x={padding}
          y={height - 12}
          width={width - 2 * padding}
          height={8}
          fill={`url(#${gradientId})`}
          rx={2}
        />
        
        {/* Spline path */}
        <path
          d={generatePath()}
          fill="none"
          stroke="white"
          strokeWidth={2}
        />
        
        {/* Nodes */}
        {nodes.map((node, i) => {
          const pos = toScreen(node);
          return (
            <g key={i}>
              {/* Node color indicator */}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={12}
                fill={node.color}
                stroke={selectedNode === i ? 'white' : 'transparent'}
                strokeWidth={2}
                style={{ cursor: 'pointer' }}
                onMouseDown={(e) => handleMouseDown(e, i)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(i);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setShowPalette(i);
                }}
              />
              {/* Inner circle */}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={6}
                fill={selectedNode === i ? 'white' : '#666'}
                style={{ cursor: 'pointer', pointerEvents: 'none' }}
              />
            </g>
          );
        })}
      </svg>
      
      {/* Controls for selected node */}
      {selectedNode !== null && (
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400 w-16">Tension:</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nodes[selectedNode].tension}
              onChange={(e) => handleTensionChange(parseFloat(e.target.value))}
              className="flex-1"
            />
            <span className="text-xs w-8">{nodes[selectedNode].tension.toFixed(2)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400 w-16">Color:</span>
            <button
              className="w-8 h-8 rounded border-2 border-gray-600"
              style={{ backgroundColor: nodes[selectedNode].color }}
              onClick={() => setShowPalette(selectedNode)}
            />
          </div>
        </div>
      )}
      
      {/* Color palette popup */}
      {showPalette !== null && (
        <div className="absolute z-10 mt-2">
          <div className="relative">
            <button
              className="absolute -top-2 -right-2 w-6 h-6 bg-gray-700 rounded-full text-xs"
              onClick={() => setShowPalette(null)}
            >
              ×
            </button>
            <ColorPalette
              onSelect={handleColorSelect}
              selectedColor={nodes[showPalette]?.color}
            />
          </div>
        </div>
      )}
      
      <p className="text-xs text-gray-500 mt-2">Double-click to add node • Double-click node to change color</p>
    </div>
  );
}

// 3D Cube Component
function GradientCube({ xNodes, yNodes, zNodes, rotation, setRotation, density, pointSize, opacity, zoom, bokeh }) {
  const canvasRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  
  const resolution = density; // Voxels per side
  
  // Calculate color at a 3D position using spline curves
  const getColorAt = useCallback((x, y, z) => {
    // Get spline values (intensity/blend factors)
    const xVal = evaluateSpline(xNodes, x);
    const yVal = evaluateSpline(yNodes, y);
    const zVal = evaluateSpline(zNodes, z);
    
    // Get colors from each axis's gradient
    const getGradientColor = (nodes, t) => {
      for (let i = 0; i < nodes.length - 1; i++) {
        if (t >= nodes[i].x && t <= nodes[i + 1].x) {
          const localT = (t - nodes[i].x) / (nodes[i + 1].x - nodes[i].x);
          return lerpColor(nodes[i].color, nodes[i + 1].color, localT);
        }
      }
      return nodes[nodes.length - 1].color;
    };
    
    const xColor = hexToRgb(getGradientColor(xNodes, x));
    const yColor = hexToRgb(getGradientColor(yNodes, y));
    const zColor = hexToRgb(getGradientColor(zNodes, z));
    
    // Blend colors based on spline values
    const r = (xColor.r * xVal + yColor.r * yVal + zColor.r * zVal) / (xVal + yVal + zVal + 0.001);
    const g = (xColor.g * xVal + yColor.g * yVal + zColor.g * zVal) / (xVal + yVal + zVal + 0.001);
    const b = (xColor.b * xVal + yColor.b * yVal + zColor.b * zVal) / (xVal + yVal + zVal + 0.001);
    
    return rgbToHex(r, g, b);
  }, [xNodes, yNodes, zNodes]);
  
  // 3D projection
  const project = useCallback((x, y, z, rotX, rotY) => {
    // Center the cube
    x -= 0.5;
    y -= 0.5;
    z -= 0.5;
    
    // Rotate around Y axis
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;
    
    // Rotate around X axis
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const y1 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;
    
    // Project to 2D with zoom
    const scale = 300 * zoom;
    const perspective = 3;
    const factor = perspective / (perspective + z2);
    
    return {
      x: x1 * factor * scale + 250,
      y: -y1 * factor * scale + 200,
      z: z2
    };
  }, [zoom]);
  
  // Render the cube
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    
    const rotX = rotation.x;
    const rotY = rotation.y;
    
    // Collect all voxels with their projected positions
    const voxels = [];
    const step = 1 / resolution;
    
    for (let xi = 0; xi < resolution; xi++) {
      for (let yi = 0; yi < resolution; yi++) {
        for (let zi = 0; zi < resolution; zi++) {
          const x = (xi + 0.5) / resolution;
          const y = (yi + 0.5) / resolution;
          const z = (zi + 0.5) / resolution;
          
          // Only draw surface voxels
          const isSurface = xi === 0 || xi === resolution - 1 ||
                           yi === 0 || yi === resolution - 1 ||
                           zi === 0 || zi === resolution - 1;
          
          if (isSurface) {
            const projected = project(x, y, z, rotX, rotY);
            const color = getColorAt(x, y, z);
            voxels.push({ projected, color, x, y, z });
          }
        }
      }
    }
    
    // Sort by depth (painter's algorithm)
    voxels.sort((a, b) => a.projected.z - b.projected.z);
    
    // Draw voxels as circles (spheres) with bokeh effect
    const voxelSize = pointSize;
    
    // Find depth range for bokeh calculation
    const depths = voxels.map(v => v.projected.z);
    const minDepth = Math.min(...depths);
    const maxDepth = Math.max(...depths);
    const depthRange = maxDepth - minDepth || 1;
    
    // Focal plane is at the front (closest to camera)
    const focalDepth = minDepth;
    
    voxels.forEach(({ projected, color }) => {
      // Calculate distance from focal plane (normalized 0-1)
      const depthDistance = Math.abs(projected.z - focalDepth) / depthRange;
      
      // Bokeh effect: blur (size increase) and opacity decrease based on depth
      const bokehBlur = 1 + depthDistance * bokeh * 4; // Size multiplier
      const bokehOpacity = 1 - depthDistance * bokeh * 0.7; // Opacity falloff
      
      const baseRadius = voxelSize * (2 / (2 + projected.z)) / 2;
      const radius = baseRadius * bokehBlur;
      
      ctx.globalAlpha = opacity * Math.max(0.1, bokehOpacity);
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    
  }, [xNodes, yNodes, zNodes, rotation, resolution, project, getColorAt, pointSize, opacity, zoom, bokeh]);
  
  const handleMouseDown = (e) => {
    setIsDragging(true);
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
  };
  
  const handleMouseMove = useCallback((e) => {
    if (!isDragging) return;
    
    const deltaX = e.clientX - lastMouseRef.current.x;
    const deltaY = e.clientY - lastMouseRef.current.y;
    
    setRotation(prev => ({
      x: prev.x + deltaY * 0.01,
      y: prev.y + deltaX * 0.01
    }));
    
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
  }, [isDragging, setRotation]);
  
  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);
  
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);
  
  return (
    <canvas
      ref={canvasRef}
      width={500}
      height={400}
      className="bg-black rounded-lg cursor-grab active:cursor-grabbing"
      onMouseDown={handleMouseDown}
    />
  );
}

// Main App
export default function GradientTool() {
  const [rotation, setRotation] = useState({ x: 0.5, y: 0.7 });
  const [density, setDensity] = useState(24);
  const [pointSize, setPointSize] = useState(8);
  const [opacity, setOpacity] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [bokeh, setBokeh] = useState(0);
  const [showGUI, setShowGUI] = useState(true);
  
  // Keyboard shortcut for toggling GUI
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'g' || e.key === 'G') {
        setShowGUI(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  // OSC/Max API message handler
  useEffect(() => {
    const handleMessage = (event) => {
      // Handle postMessage from parent (for Max/MSP [jweb] or similar)
      const { address, value } = event.data;
      if (!address) return;
      
      switch (address) {
        case '/density':
          setDensity(Math.max(4, Math.min(40, value)));
          break;
        case '/pointSize':
        case '/point_size':
          setPointSize(Math.max(2, Math.min(40, value)));
          break;
        case '/opacity':
          setOpacity(Math.max(0.1, Math.min(1, value)));
          break;
        case '/zoom':
          setZoom(Math.max(0.5, Math.min(3, value)));
          break;
        case '/bokeh':
          setBokeh(Math.max(0, Math.min(1, value)));
          break;
        case '/rotationX':
        case '/rotation_x':
          setRotation(prev => ({ ...prev, x: value }));
          break;
        case '/rotationY':
        case '/rotation_y':
          setRotation(prev => ({ ...prev, y: value }));
          break;
        case '/showGUI':
        case '/show_gui':
          setShowGUI(!!value);
          break;
        case '/toggleGUI':
        case '/toggle_gui':
          setShowGUI(prev => !prev);
          break;
        case '/reset':
          resetCurves();
          break;
      }
    };
    
    window.addEventListener('message', handleMessage);
    
    // Also expose a global function for direct JS calls (useful in Max [jweb])
    window.oscMessage = (address, value) => {
      handleMessage({ data: { address, value } });
    };
    
    // Log available OSC addresses
    console.log(`
OSC/Max API Addresses:
  /density [4-40] - Grid resolution
  /pointSize or /point_size [2-40] - Sphere size
  /opacity [0.1-1] - Transparency
  /zoom [0.5-3] - Camera zoom
  /bokeh [0-1] - Depth of field blur
  /rotationX or /rotation_x [float] - Camera X rotation (radians)
  /rotationY or /rotation_y [float] - Camera Y rotation (radians)
  /showGUI or /show_gui [0/1] - Show/hide GUI
  /toggleGUI or /toggle_gui - Toggle GUI visibility
  /reset - Reset all parameters

Usage in Max [jweb]:
  [message /density 20] -> [js window.oscMessage('/density', 20)]
  
Or via postMessage:
  window.postMessage({ address: '/density', value: 20 }, '*')
    `);
    
    return () => {
      window.removeEventListener('message', handleMessage);
      delete window.oscMessage;
    };
  }, []);
  
  const [xNodes, setXNodes] = useState([
    { x: 0, y: 0.2, tension: 0.5, color: '#FF0000' },
    { x: 1, y: 0.8, tension: 0.5, color: '#FFFF00' }
  ]);
  
  const [yNodes, setYNodes] = useState([
    { x: 0, y: 0.3, tension: 0.5, color: '#00FF00' },
    { x: 1, y: 0.7, tension: 0.5, color: '#00FFFF' }
  ]);
  
  const [zNodes, setZNodes] = useState([
    { x: 0, y: 0.4, tension: 0.5, color: '#0000FF' },
    { x: 1, y: 0.6, tension: 0.5, color: '#FF00FF' }
  ]);
  
  const resetCurves = () => {
    setXNodes([
      { x: 0, y: 0.2, tension: 0.5, color: '#FF0000' },
      { x: 1, y: 0.8, tension: 0.5, color: '#FFFF00' }
    ]);
    setYNodes([
      { x: 0, y: 0.3, tension: 0.5, color: '#00FF00' },
      { x: 1, y: 0.7, tension: 0.5, color: '#00FFFF' }
    ]);
    setZNodes([
      { x: 0, y: 0.4, tension: 0.5, color: '#0000FF' },
      { x: 1, y: 0.6, tension: 0.5, color: '#FF00FF' }
    ]);
    setRotation({ x: 0.5, y: 0.7 });
    setDensity(24);
    setPointSize(8);
    setOpacity(1);
    setZoom(1);
    setBokeh(0);
  };
  
  return (
    <div className={`min-h-screen bg-gray-950 text-white ${showGUI ? 'p-6' : 'p-0 flex items-center justify-center'}`}>
      {showGUI ? (
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-bold">3D Gradient Cube Tool</h1>
            <div className="flex gap-2 items-center">
              <span className="text-sm text-gray-500">Press G to toggle GUI</span>
              <button
                onClick={resetCurves}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition"
              >
                Reset
              </button>
            </div>
          </div>
        
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 3D Cube View */}
            <div className="flex flex-col items-center">
              <GradientCube
                xNodes={xNodes}
                yNodes={yNodes}
                zNodes={zNodes}
                rotation={rotation}
                setRotation={setRotation}
                density={density}
                pointSize={pointSize}
                opacity={opacity}
                zoom={zoom}
                bokeh={bokeh}
              />
              <p className="text-gray-400 text-sm mt-2">Click and drag to rotate</p>
            
              {/* Density and Point Size Controls */}
              <div className="w-full mt-4 space-y-3 bg-gray-900 p-4 rounded-lg">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Density:</span>
                  <input
                    type="range"
                    min={4}
                    max={40}
                    step={1}
                    value={density}
                    onChange={(e) => setDensity(parseInt(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm w-8 text-right">{density}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Point Size:</span>
                  <input
                    type="range"
                    min={2}
                    max={40}
                    step={1}
                    value={pointSize}
                    onChange={(e) => setPointSize(parseInt(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm w-8 text-right">{pointSize}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Opacity:</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={opacity}
                    onChange={(e) => setOpacity(parseFloat(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm w-8 text-right">{Math.round(opacity * 100)}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Zoom:</span>
                  <input
                    type="range"
                    min={0.5}
                    max={3}
                    step={0.1}
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm w-8 text-right">{zoom.toFixed(1)}x</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Bokeh:</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bokeh}
                    onChange={(e) => setBokeh(parseFloat(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-sm w-8 text-right">{Math.round(bokeh * 100)}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Rotation X:</span>
                  <input
                    type="range"
                    min={-3.14159}
                    max={3.14159}
                    step={0.01}
                    value={rotation.x}
                    onChange={(e) => setRotation(prev => ({ ...prev, x: parseFloat(e.target.value) }))}
                    className="flex-1"
                  />
                  <span className="text-sm w-12 text-right">{rotation.x.toFixed(2)}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400 w-20">Rotation Y:</span>
                  <input
                    type="range"
                    min={-3.14159}
                    max={3.14159}
                    step={0.01}
                    value={rotation.y}
                    onChange={(e) => setRotation(prev => ({ ...prev, y: parseFloat(e.target.value) }))}
                    className="flex-1"
                  />
                  <span className="text-sm w-12 text-right">{rotation.y.toFixed(2)}</span>
                </div>
              </div>
            
              {/* OSC Info */}
              <div className="w-full mt-2 p-3 bg-gray-800 rounded-lg text-xs text-gray-400">
                <p className="font-semibold text-gray-300 mb-1">OSC / Max API</p>
                <code className="block">/density /pointSize /opacity /zoom /bokeh /rotationX /rotationY /showGUI /toggleGUI /reset</code>
              </div>
            </div>
          
            {/* Curve Editors */}
            <div className="space-y-4">
              <SplineEditor
                nodes={xNodes}
                setNodes={setXNodes}
                startColor={xNodes[0].color}
                endColor={xNodes[xNodes.length - 1].color}
                label="X Axis Gradient"
                axis="x"
              />
              <SplineEditor
                nodes={yNodes}
                setNodes={setYNodes}
                startColor={yNodes[0].color}
                endColor={yNodes[yNodes.length - 1].color}
                label="Y Axis Gradient"
                axis="y"
              />
              <SplineEditor
                nodes={zNodes}
                setNodes={setZNodes}
                startColor={zNodes[0].color}
                endColor={zNodes[zNodes.length - 1].color}
                label="Z Axis Gradient"
                axis="z"
              />
            </div>
          </div>
        
          <div className="mt-6 p-4 bg-gray-900 rounded-lg">
            <h2 className="font-semibold mb-2">Instructions</h2>
            <ul className="text-sm text-gray-400 space-y-1">
              <li>• <strong>Rotate cube:</strong> Click and drag on the 3D view</li>
              <li>• <strong>Add control point:</strong> Double-click on a curve editor</li>
              <li>• <strong>Move point:</strong> Click and drag a node</li>
              <li>• <strong>Change color:</strong> Double-click a node to open color palette</li>
              <li>• <strong>Adjust tension:</strong> Select a node and use the tension slider</li>
              <li>• <strong>Delete point:</strong> Select a middle node and click Delete</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="relative w-full h-screen flex items-center justify-center">
          <GradientCube
            xNodes={xNodes}
            yNodes={yNodes}
            zNodes={zNodes}
            rotation={rotation}
            setRotation={setRotation}
            density={density}
            pointSize={pointSize}
            opacity={opacity}
            zoom={zoom}
            bokeh={bokeh}
          />
        </div>
      )}
    </div>
  );
}
