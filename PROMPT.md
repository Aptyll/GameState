# One-Shot Project Recreation Prompt

Build a multiplayer game-state test application with the following specifications:

## Tech Stack
- **Backend**: Node.js with Express and Socket.io for WebSocket communication
- **Frontend**: Vanilla JavaScript with WebGL for rendering (no frameworks)
- **Hosting**: Local server running on port 3000
- **Theme**: Dark mode UI

## Core Requirements

### Server-Side (server.js)
- Express server serving static files from `public/` directory
- Socket.io server handling WebSocket connections
- Game state management supporting up to 10 concurrent players
- 60 tick rate game loop (60 updates per second)
- Player class with:
  - Unique ID, position (x, y), velocity (vx, vy)
  - Size: 20 pixels
  - Unique color per player using HSL color space (golden angle distribution: `hue = (id * 137.508) % 360`)
- Movement handling: WASD/Arrow keys input, speed: 150 pixels/second, diagonal movement normalized (multiply by 0.707)
- Collision detection and resolution between player squares:
  - Check distance between centers vs combined radii
  - Separate overlapping players
  - Apply bounce effect with 0.3 strength
  - Max speed clamping at 200 pixels/second
- Broadcast game state to all clients every tick

### Client-Side Architecture

#### HTML (public/index.html)
- Dark theme (#0a0a0a background, #111111 canvas)
- UI bar showing connection status and player count
- Canvas container with WebGL canvas and overlay canvas for grid
- Load Socket.io client library, renderer.js, gridOverlay.js, and client.js

#### WebGL Renderer (public/renderer.js)
- WebGL context initialization
- Vertex shader: Transform world coordinates to screen space with camera centering
  - Formula: `screenPos = (worldPos - cameraPos) * scale + screenCenter`
  - Convert to clip space: `clipSpace = (screenPos / resolution) * 2.0 - 1.0`
- Fragment shader: Simple color output
- HSL to RGB color conversion
- Methods:
  - `drawSquare(x, y, size, color)`: Render colored squares
  - `renderGrid(gridSize)`: Draw subtle grid lines (rgba(100, 100, 100, 0.15))
  - `setCamera(x, y, scale)`: Update camera position (scale = 1.0)
  - `render(players)`: Clear, draw grid, then draw all players

#### Grid Overlay (public/gridOverlay.js)
- Canvas 2D overlay for grid coordinate numbers
- Grid size: 100 units
- Render coordinate text (format: "x,y") at grid intersections
- Minimalist styling: rgba(120, 120, 120, 0.35), 10px monospace font
- Only render numbers visible on screen (with 5px margin from edges)
- World-to-screen coordinate transformation matching WebGL camera

#### Client Logic (public/client.js)
- Socket.io client connection
- Input handling: WASD and Arrow keys
- Client-side prediction for local player movement
- State interpolation for other players (50ms delay)
- Server reconciliation: Smooth correction when prediction differs from server
- Camera follows local player (centered on screen)
- Game loop using requestAnimationFrame:
  - Update prediction
  - Reconcile with server periodically
  - Interpolate other players' positions
  - Render all players
  - Render grid overlay

### Movement System Details
- **Input**: WASD or Arrow keys
- **Speed**: 150 pixels/second
- **Diagonal**: Normalized to maintain consistent speed (multiply by 0.707)
- **Client Prediction**: Immediate local movement before server confirmation
- **Interpolation**: Smooth movement for other players using state history
- **Reconciliation**: If prediction error > 50px, snap to server; otherwise smooth correction (20% lerp)

### Visual Features
- **Player Squares**: 20x20 pixels, colored by player ID
- **Grid**: 100-unit spacing, subtle gray lines
- **Grid Numbers**: Show world coordinates at intersections (e.g., "0,0", "100,0")
- **Camera**: Always centers on local player
- **World**: Infinite scrolling (no boundaries)

### File Structure
```
gstate1/
├── package.json
├── server.js
├── .gitignore
└── public/
    ├── index.html
    ├── renderer.js
    ├── gridOverlay.js
    └── client.js
```

### Package.json Dependencies
- express: ^4.18.2
- socket.io: ^4.6.1

### Key Implementation Notes
1. Server spawns players at random positions within ±200 units of origin
2. Server validates and normalizes input before applying velocity
3. Client sends input updates throttled to ~60fps
4. Client maintains state history for interpolation (500ms window)
5. Grid overlay uses separate canvas for text rendering (better performance)
6. WebGL shader properly handles Y-axis flip for screen coordinates
7. All rendering uses WebGL except grid numbers (Canvas 2D)

### Testing
- Open multiple browser tabs/windows to `http://localhost:3000`
- Each tab represents one player
- Use WASD to move your square
- Camera should follow your player (centered on screen)
- Grid should show coordinates as you move
- Squares should collide and bounce off each other
- Movement should feel smooth and responsive

Build this as a complete, working multiplayer game-state test focusing on smooth movement synchronization between server and clients.
