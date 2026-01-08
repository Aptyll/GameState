// Client-side game logic
class GameClient {
  constructor() {
    this.socket = io();
    this.renderer = new Renderer(document.getElementById('gameCanvas'));
    this.gridOverlay = new GridOverlay(document.getElementById('gridOverlay'));
    this.minimap = new Minimap(document.getElementById('minimap'));
    this.playerId = null;
    this.players = new Map();
    this.localPlayer = null;
    
    // Input state
    this.keys = {};
    this.lastInputTime = 0;
    
    // Client-side prediction
    this.predictedState = new Map();
    this.serverState = new Map();
    
    // Smooth interpolation
    this.interpolationDelay = 50; // ms
    this.stateHistory = new Map();
    
    // Camera state for grid overlay
    this.cameraX = 0;
    this.cameraY = 0;
    this.cameraScale = 1.0;
    
    this.setupEventListeners();
    this.setupSocketListeners();
    this.startGameLoop();
  }

  setupEventListeners() {
    // Keyboard input
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        this.keys[key] = true;
        this.sendInput();
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        this.keys[key] = false;
        this.sendInput();
        e.preventDefault();
      }
    });

    // Prevent context menu on right click
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setupSocketListeners() {
    this.socket.on('connect', () => {
      console.log('Connected to server');
      document.getElementById('connectionStatus').className = 'connected';
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server');
      document.getElementById('connectionStatus').className = 'disconnected';
    });

    this.socket.on('playerId', (id) => {
      this.playerId = id;
      console.log('Player ID:', id);
      
      // Initialize predicted state when we get player ID
      const serverState = this.serverState.get(id);
      if (serverState) {
        this.predictedState.set(id, { ...serverState });
      }
    });

    this.socket.on('gameState', (state) => {
      this.handleServerState(state);
    });
  }

  handleServerState(state) {
    const now = Date.now();
    
    // Store state in history for interpolation
    state.players.forEach(player => {
      if (!this.stateHistory.has(player.id)) {
        this.stateHistory.set(player.id, []);
      }
      
      const history = this.stateHistory.get(player.id);
      history.push({
        x: player.x,
        y: player.y,
        vx: player.vx,
        vy: player.vy,
        timestamp: now
      });
      
      // Keep only recent history (last 500ms)
      while (history.length > 0 && now - history[0].timestamp > 500) {
        history.shift();
      }
    });
    
    // Update server state
    state.players.forEach(player => {
      this.serverState.set(player.id, {
        id: player.id,
        x: player.x,
        y: player.y,
        vx: player.vx,
        vy: player.vy,
        color: player.color,
        size: 20
      });
      
      // Initialize predicted state for local player if not exists
      if (player.id === this.playerId && !this.predictedState.has(player.id)) {
        this.predictedState.set(player.id, {
          id: player.id,
          x: player.x,
          y: player.y,
          vx: player.vx,
          vy: player.vy,
          color: player.color,
          size: 20
        });
      }
    });
    
    // Remove players that left
    const currentPlayerIds = new Set(state.players.map(p => p.id));
    for (const id of this.serverState.keys()) {
      if (!currentPlayerIds.has(id)) {
        this.serverState.delete(id);
        this.stateHistory.delete(id);
        this.predictedState.delete(id);
      }
    }
    
    // Update player count
    document.getElementById('playerCount').textContent = state.players.length;
  }

  sendInput() {
    const now = Date.now();
    
    // Check if this is a stop command (all keys released)
    const hasAnyKey = this.keys['w'] || this.keys['a'] || this.keys['s'] || this.keys['d'] ||
                      this.keys['arrowup'] || this.keys['arrowdown'] || 
                      this.keys['arrowleft'] || this.keys['arrowright'];
    
    // Always send stop commands immediately (no throttling)
    // Throttle movement commands to ~60fps to reduce network traffic
    if (hasAnyKey && now - this.lastInputTime < 16) {
      return; // Throttle movement commands
    }
    
    this.lastInputTime = now;
    
    this.socket.emit('playerInput', {
      keys: {
        w: this.keys['w'] || false,
        a: this.keys['a'] || false,
        s: this.keys['s'] || false,
        d: this.keys['d'] || false,
        ArrowUp: this.keys['arrowup'] || false,
        ArrowDown: this.keys['arrowdown'] || false,
        ArrowLeft: this.keys['arrowleft'] || false,
        ArrowRight: this.keys['arrowright'] || false
      }
    });
  }

  interpolateState(playerId, targetTime) {
    const history = this.stateHistory.get(playerId);
    if (!history || history.length < 2) {
      const state = this.serverState.get(playerId);
      return state ? { ...state } : null;
    }
    
    // Find the two states to interpolate between
    let before = null;
    let after = null;
    
    for (let i = 0; i < history.length - 1; i++) {
      if (history[i].timestamp <= targetTime && history[i + 1].timestamp >= targetTime) {
        before = history[i];
        after = history[i + 1];
        break;
      }
    }
    
    if (!before || !after) {
      // Use most recent state
      const latest = history[history.length - 1];
      const state = this.serverState.get(playerId);
      return state ? { ...state, x: latest.x, y: latest.y } : null;
    }
    
    // Interpolate
    const t = (targetTime - before.timestamp) / (after.timestamp - before.timestamp);
    const state = this.serverState.get(playerId);
    
    return {
      ...state,
      x: before.x + (after.x - before.x) * t,
      y: before.y + (after.y - before.y) * t
    };
  }

  updatePrediction(deltaTime) {
    if (this.playerId === null) return;
    
    // Client-side prediction for local player
    const speed = 150;
    let vx = 0;
    let vy = 0;
    
    if (this.keys['w'] || this.keys['arrowup']) vy -= speed;
    if (this.keys['s'] || this.keys['arrowdown']) vy += speed;
    if (this.keys['a'] || this.keys['arrowleft']) vx -= speed;
    if (this.keys['d'] || this.keys['arrowright']) vx += speed;
    
    if (vx !== 0 && vy !== 0) {
      vx *= 0.707;
      vy *= 0.707;
    }
    
    const predicted = this.predictedState.get(this.playerId) || this.serverState.get(this.playerId);
    if (predicted) {
      predicted.x += vx * deltaTime;
      predicted.y += vy * deltaTime;
      predicted.vx = vx;
      predicted.vy = vy;
      this.predictedState.set(this.playerId, predicted);
    }
  }

  reconcileWithServer() {
    if (this.playerId === null) return;
    
    const serverState = this.serverState.get(this.playerId);
    const predictedState = this.predictedState.get(this.playerId);
    
    if (serverState && predictedState) {
      // If prediction is too far off, snap to server
      const dx = predictedState.x - serverState.x;
      const dy = predictedState.y - serverState.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance > 50) {
        // Snap to server position and velocity
        predictedState.x = serverState.x;
        predictedState.y = serverState.y;
        predictedState.vx = serverState.vx;
        predictedState.vy = serverState.vy;
      } else {
        // Smooth correction for position
        predictedState.x += (serverState.x - predictedState.x) * 0.2;
        predictedState.y += (serverState.y - predictedState.y) * 0.2;
        
        // Sync velocity from server (critical: server is authoritative for velocity)
        // If server says stop (vx=0, vy=0), we must stop immediately
        // Otherwise, smoothly blend velocity
        if (serverState.vx === 0 && serverState.vy === 0) {
          // Server says stop - immediately stop predicted movement
          predictedState.vx = 0;
          predictedState.vy = 0;
        } else {
          // Server has velocity - blend towards it
          predictedState.vx += (serverState.vx - predictedState.vx) * 0.3;
          predictedState.vy += (serverState.vy - predictedState.vy) * 0.3;
        }
      }
    }
  }

  startGameLoop() {
    let lastTime = performance.now();
    
    const gameLoop = (currentTime) => {
      const deltaTime = Math.min((currentTime - lastTime) / 1000, 0.1); // Cap at 100ms
      lastTime = currentTime;
      
      // Update prediction
      this.updatePrediction(deltaTime);
      
      // Reconcile with server every frame (critical for velocity sync)
      // This ensures server-authoritative velocity is respected immediately
      this.reconcileWithServer();
      
      // Prepare render state with interpolation
      const renderTime = currentTime - this.interpolationDelay;
      const renderPlayers = [];
      
      for (const playerId of this.serverState.keys()) {
        let playerState;
        
        if (playerId === this.playerId && this.predictedState.has(playerId)) {
          // Use prediction for local player
          playerState = this.predictedState.get(playerId);
        } else {
          // Use interpolated state for other players
          playerState = this.interpolateState(playerId, renderTime);
        }
        
        if (playerState) {
          renderPlayers.push(playerState);
        }
      }
      
      // Update camera to follow local player
      if (this.playerId !== null) {
        let localPlayer = null;
        
        // Try to find local player in render list
        for (const player of renderPlayers) {
          const predicted = this.predictedState.get(this.playerId);
          const server = this.serverState.get(this.playerId);
          
          if (predicted && Math.abs(player.x - predicted.x) < 0.1 && Math.abs(player.y - predicted.y) < 0.1) {
            localPlayer = player;
            break;
          } else if (server && Math.abs(player.x - server.x) < 0.1 && Math.abs(player.y - server.y) < 0.1) {
            localPlayer = player;
            break;
          }
        }
        
        // Fallback: use predicted or server state directly
        if (!localPlayer) {
          const predicted = this.predictedState.get(this.playerId);
          const server = this.serverState.get(this.playerId);
          if (predicted) {
            localPlayer = predicted;
          } else if (server) {
            localPlayer = server;
          }
        }
        
        if (localPlayer) {
          this.cameraX = localPlayer.x;
          this.cameraY = localPlayer.y;
          this.cameraScale = 1.0;
          this.renderer.setCamera(localPlayer.x, localPlayer.y, 1.0);
        }
      }
      
      // Render
      this.renderer.render(renderPlayers);
      
      // Render grid overlay
      this.gridOverlay.render(this.cameraX, this.cameraY, this.cameraScale);
      
      // Render minimap
      if (this.playerId !== null && renderPlayers.length > 0) {
        const canvas = this.renderer.canvas;
        this.minimap.render(
          renderPlayers,
          this.playerId,
          this.cameraX,
          this.cameraY,
          canvas.width,
          canvas.height,
          this.cameraScale
        );
      }
      
      requestAnimationFrame(gameLoop);
    };
    
    requestAnimationFrame(gameLoop);
  }
}

// Initialize game when page loads
window.addEventListener('DOMContentLoaded', () => {
  new GameClient();
});
