const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Game state
const gameState = {
  players: new Map(),
  nextPlayerId: 0
};

// Player class
class Player {
  constructor(id, x = 0, y = 0) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.size = 20;
    this.color = this.generateColor(id);
  }

  generateColor(id) {
    const hue = (id * 137.508) % 360; // Golden angle for color distribution
    return `hsl(${hue}, 70%, 50%)`;
  }

  update(deltaTime) {
    // Apply velocity
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;
    
    // Clamp velocity for smooth movement
    const maxSpeed = 200; // pixels per second
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > maxSpeed) {
      this.vx = (this.vx / speed) * maxSpeed;
      this.vy = (this.vy / speed) * maxSpeed;
    }
  }

  setVelocity(vx, vy) {
    this.vx = vx;
    this.vy = vy;
  }

  checkCollision(other) {
    if (this.id === other.id) return false;
    
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = (this.size + other.size) / 2;
    
    return distance < minDistance;
  }

  resolveCollision(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = (this.size + other.size) / 2;
    
    if (distance < minDistance && distance > 0) {
      // Separate players
      const overlap = minDistance - distance;
      const separationX = (dx / distance) * overlap * 0.5;
      const separationY = (dy / distance) * overlap * 0.5;
      
      this.x += separationX;
      this.y += separationY;
      other.x -= separationX;
      other.y -= separationY;
      
      // Bounce effect
      const relativeVx = this.vx - other.vx;
      const relativeVy = this.vy - other.vy;
      const dotProduct = relativeVx * dx + relativeVy * dy;
      
      if (dotProduct < 0) {
        const bounceStrength = 0.3;
        const impulse = (2 * dotProduct) / (distance * distance);
        this.vx -= impulse * dx * bounceStrength;
        this.vy -= impulse * dy * bounceStrength;
        other.vx += impulse * dx * bounceStrength;
        other.vy += impulse * dy * bounceStrength;
      }
    }
  }
}

// Game loop
let lastUpdate = Date.now();
const TICK_RATE = 60; // updates per second
const TICK_INTERVAL = 1000 / TICK_RATE;

function gameLoop() {
  const now = Date.now();
  const deltaTime = (now - lastUpdate) / 1000;
  lastUpdate = now;

  // Update all players
  const players = Array.from(gameState.players.values());
  players.forEach(player => player.update(deltaTime));

  // Collision detection and resolution
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      players[i].resolveCollision(players[j]);
    }
  }

  // Broadcast game state to all clients
  const state = {
    players: players.map(p => ({
      id: p.id,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      color: p.color
    }))
  };

  io.emit('gameState', state);
}

setInterval(gameLoop, TICK_INTERVAL);

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Create new player
  const playerId = gameState.nextPlayerId++;
  const startX = (Math.random() - 0.5) * 200;
  const startY = (Math.random() - 0.5) * 200;
  const player = new Player(playerId, startX, startY);
  gameState.players.set(socket.id, player);

  // Send initial game state
  socket.emit('playerId', playerId);
  socket.emit('gameState', {
    players: Array.from(gameState.players.values()).map(p => ({
      id: p.id,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      color: p.color
    }))
  });

  // Handle player input
  socket.on('playerInput', (input) => {
    const player = gameState.players.get(socket.id);
    if (player) {
      const speed = 150; // pixels per second
      let vx = 0;
      let vy = 0;

      if (input.keys.w || input.keys.ArrowUp) vy -= speed;
      if (input.keys.s || input.keys.ArrowDown) vy += speed;
      if (input.keys.a || input.keys.ArrowLeft) vx -= speed;
      if (input.keys.d || input.keys.ArrowRight) vx += speed;

      // Normalize diagonal movement
      if (vx !== 0 && vy !== 0) {
        vx *= 0.707; // 1/sqrt(2)
        vy *= 0.707;
      }

      player.setVelocity(vx, vy);
    }
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    gameState.players.delete(socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
