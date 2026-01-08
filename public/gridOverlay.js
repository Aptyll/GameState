// Grid Overlay Renderer (Canvas 2D for text)
class GridOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const displayWidth = this.canvas.parentElement.clientWidth;
    const displayHeight = this.canvas.parentElement.clientHeight;
    
    if (this.canvas.width !== displayWidth || this.canvas.height !== displayHeight) {
      this.canvas.width = displayWidth;
      this.canvas.height = displayHeight;
    }
  }

  worldToScreen(x, y, cameraX, cameraY, scale) {
    const screenX = (x - cameraX) * scale + this.canvas.width / 2;
    const screenY = (y - cameraY) * scale + this.canvas.height / 2;
    return { x: screenX, y: screenY };
  }

  render(cameraX, cameraY, scale = 1.0, gridSize = 100) {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Calculate visible grid bounds
    const halfWidth = this.canvas.width / (2 * scale);
    const halfHeight = this.canvas.height / (2 * scale);
    
    const minX = Math.floor((cameraX - halfWidth) / gridSize) * gridSize;
    const maxX = Math.ceil((cameraX + halfWidth) / gridSize) * gridSize;
    const minY = Math.floor((cameraY - halfHeight) / gridSize) * gridSize;
    const maxY = Math.ceil((cameraY + halfHeight) / gridSize) * gridSize;
    
    // Draw grid numbers (minimalist style)
    this.ctx.fillStyle = 'rgba(120, 120, 120, 0.35)';
    this.ctx.font = '10px "Courier New", monospace';
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'top';
    
    // Draw numbers at grid intersections (only show every 100 units)
    for (let x = minX; x <= maxX; x += gridSize) {
      for (let y = minY; y <= maxY; y += gridSize) {
        const screen = this.worldToScreen(x, y, cameraX, cameraY, scale);
        
        // Only draw if on screen and not too close to edges
        if (screen.x >= 5 && screen.x <= this.canvas.width - 5 &&
            screen.y >= 5 && screen.y <= this.canvas.height - 5) {
          // Draw coordinate text in minimalist format
          const text = `${x},${y}`;
          this.ctx.fillText(text, screen.x + 2, screen.y + 2);
        }
      }
    }
  }
}
