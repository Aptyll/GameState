// Minimap Renderer (WoW-style)
class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = 200; // minimap size in pixels
    this.worldViewRadius = 1500; // world units visible in minimap
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = this.size;
    this.canvas.height = this.size;
  }

  worldToMinimap(worldX, worldY, centerX, centerY) {
    const scale = this.size / (this.worldViewRadius * 2);
    const minimapX = (worldX - centerX) * scale + this.size / 2;
    const minimapY = (worldY - centerY) * scale + this.size / 2;
    return { x: minimapX, y: minimapY };
  }

  render(players, localPlayerId, cameraX, cameraY, viewportWidth, viewportHeight, viewportScale) {
    // Clear with semi-transparent background
    this.ctx.fillStyle = 'rgba(20, 20, 20, 0.85)';
    this.ctx.fillRect(0, 0, this.size, this.size);
    
    // Draw border (WoW-style)
    this.ctx.strokeStyle = 'rgba(100, 100, 100, 0.6)';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(1, 1, this.size - 2, this.size - 2);
    
    // Draw inner border
    this.ctx.strokeStyle = 'rgba(50, 50, 50, 0.8)';
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(2, 2, this.size - 4, this.size - 4);
    
    // Draw grid lines (subtle)
    const gridSize = 100;
    const scale = this.size / (this.worldViewRadius * 2);
    const minX = cameraX - this.worldViewRadius;
    const maxX = cameraX + this.worldViewRadius;
    const minY = cameraY - this.worldViewRadius;
    const maxY = cameraY + this.worldViewRadius;
    
    this.ctx.strokeStyle = 'rgba(60, 60, 60, 0.3)';
    this.ctx.lineWidth = 0.5;
    
    // Vertical grid lines
    for (let x = Math.floor(minX / gridSize) * gridSize; x <= maxX; x += gridSize) {
      const pos = this.worldToMinimap(x, cameraY, cameraX, cameraY);
      if (pos.x >= 0 && pos.x <= this.size) {
        this.ctx.beginPath();
        this.ctx.moveTo(pos.x, 0);
        this.ctx.lineTo(pos.x, this.size);
        this.ctx.stroke();
      }
    }
    
    // Horizontal grid lines
    for (let y = Math.floor(minY / gridSize) * gridSize; y <= maxY; y += gridSize) {
      const pos = this.worldToMinimap(cameraX, y, cameraX, cameraY);
      if (pos.y >= 0 && pos.y <= this.size) {
        this.ctx.beginPath();
        this.ctx.moveTo(0, pos.y);
        this.ctx.lineTo(this.size, pos.y);
        this.ctx.stroke();
      }
    }
    
    // Draw center crosshair
    this.ctx.strokeStyle = 'rgba(150, 150, 150, 0.4)';
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.moveTo(this.size / 2 - 5, this.size / 2);
    this.ctx.lineTo(this.size / 2 + 5, this.size / 2);
    this.ctx.moveTo(this.size / 2, this.size / 2 - 5);
    this.ctx.lineTo(this.size / 2, this.size / 2 + 5);
    this.ctx.stroke();
    
    // Draw viewport indicator (what's visible on main screen)
    const viewportWorldWidth = viewportWidth / viewportScale;
    const viewportWorldHeight = viewportHeight / viewportScale;
    const viewportMinimapWidth = viewportWorldWidth * scale;
    const viewportMinimapHeight = viewportWorldHeight * scale;
    
    this.ctx.strokeStyle = 'rgba(100, 150, 255, 0.5)';
    this.ctx.lineWidth = 1.5;
    this.ctx.strokeRect(
      this.size / 2 - viewportMinimapWidth / 2,
      this.size / 2 - viewportMinimapHeight / 2,
      viewportMinimapWidth,
      viewportMinimapHeight
    );
    
    // Draw all players as dots
    players.forEach(player => {
      const pos = this.worldToMinimap(player.x, player.y, cameraX, cameraY);
      
      // Only draw if within minimap bounds
      if (pos.x >= -3 && pos.x <= this.size + 3 && pos.y >= -3 && pos.y <= this.size + 3) {
        const isLocalPlayer = player.id === localPlayerId;
        const dotSize = isLocalPlayer ? 4 : 3;
        
        // Parse color
        let color = player.color || '#ffffff';
        if (color.startsWith('hsl')) {
          // Convert HSL to RGB for minimap
          const match = color.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/);
          if (match) {
            const h = parseInt(match[1]) / 360;
            const s = parseInt(match[2]) / 100;
            const l = parseInt(match[3]) / 100;
            
            const c = (1 - Math.abs(2 * l - 1)) * s;
            const x = c * (1 - Math.abs((h * 6) % 2 - 1));
            const m = l - c / 2;
            
            let r, g, b;
            if (h < 1/6) { r = c; g = x; b = 0; }
            else if (h < 2/6) { r = x; g = c; b = 0; }
            else if (h < 3/6) { r = 0; g = c; b = x; }
            else if (h < 4/6) { r = 0; g = x; b = c; }
            else if (h < 5/6) { r = x; g = 0; b = c; }
            else { r = c; g = 0; b = x; }
            
            color = `rgb(${Math.round((r + m) * 255)}, ${Math.round((g + m) * 255)}, ${Math.round((b + m) * 255)})`;
          }
        }
        
        // Draw player dot
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.arc(pos.x, pos.y, dotSize, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Highlight local player with ring
        if (isLocalPlayer) {
          this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          this.ctx.lineWidth = 1.5;
          this.ctx.beginPath();
          this.ctx.arc(pos.x, pos.y, dotSize + 1, 0, Math.PI * 2);
          this.ctx.stroke();
        }
      }
    });
  }
}
