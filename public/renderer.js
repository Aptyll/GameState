// WebGL Renderer
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    
    if (!this.gl) {
      throw new Error('WebGL not supported');
    }

    this.initShaders();
    this.initBuffers();
    
    // Camera
    this.cameraX = 0;
    this.cameraY = 0;
    this.cameraScale = 1.0;
    
    // Resize handler
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  initShaders() {
    const vertexShaderSource = `
      attribute vec2 a_position;
      uniform vec2 u_resolution;
      uniform vec2 u_camera;
      uniform float u_scale;
      
      void main() {
        // Transform world coordinates to screen space
        // Camera is at center of screen, so: screenPos = (worldPos - cameraPos) * scale + screenCenter
        vec2 worldPos = a_position - u_camera;
        vec2 screenPos = worldPos * u_scale;
        screenPos += u_resolution * 0.5;
        
        // Convert to clip space (-1 to 1)
        vec2 clipSpace = (screenPos / u_resolution) * 2.0 - 1.0;
        // Flip Y axis (screen Y increases downward, clip Y increases upward)
        gl_Position = vec4(clipSpace.x, -clipSpace.y, 0, 1);
      }
    `;

    const fragmentShaderSource = `
      precision mediump float;
      uniform vec4 u_color;
      
      void main() {
        gl_FragColor = u_color;
      }
    `;

    const vertexShader = this.createShader(this.gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = this.createShader(this.gl.FRAGMENT_SHADER, fragmentShaderSource);
    
    this.program = this.createProgram(vertexShader, fragmentShader);
    
    // Get attribute and uniform locations
    this.positionLocation = this.gl.getAttribLocation(this.program, 'a_position');
    this.resolutionLocation = this.gl.getUniformLocation(this.program, 'u_resolution');
    this.cameraLocation = this.gl.getUniformLocation(this.program, 'u_camera');
    this.scaleLocation = this.gl.getUniformLocation(this.program, 'u_scale');
    this.colorLocation = this.gl.getUniformLocation(this.program, 'u_color');
  }

  createShader(type, source) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      console.error('Shader compilation error:', this.gl.getShaderInfoLog(shader));
      this.gl.deleteShader(shader);
      return null;
    }
    
    return shader;
  }

  createProgram(vertexShader, fragmentShader) {
    const program = this.gl.createProgram();
    this.gl.attachShader(program, vertexShader);
    this.gl.attachShader(program, fragmentShader);
    this.gl.linkProgram(program);
    
    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      console.error('Program linking error:', this.gl.getProgramInfoLog(program));
      this.gl.deleteProgram(program);
      return null;
    }
    
    return program;
  }

  initBuffers() {
    // Create position buffer for a square
    const positions = [
      -0.5, -0.5,
       0.5, -0.5,
      -0.5,  0.5,
      -0.5,  0.5,
       0.5, -0.5,
       0.5,  0.5,
    ];
    
    this.positionBuffer = this.gl.createBuffer();
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(positions), this.gl.STATIC_DRAW);
  }

  resize() {
    const displayWidth = this.canvas.clientWidth;
    const displayHeight = this.canvas.clientHeight;
    
    if (this.canvas.width !== displayWidth || this.canvas.height !== displayHeight) {
      this.canvas.width = displayWidth;
      this.canvas.height = displayHeight;
      this.gl.viewport(0, 0, displayWidth, displayHeight);
    }
  }

  setCamera(x, y, scale = 1.0) {
    this.cameraX = x;
    this.cameraY = y;
    this.cameraScale = scale;
  }

  hslToRgb(h, s, l) {
    h /= 360;
    s /= 100;
    l /= 100;
    
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    
    return [r, g, b, 1.0];
  }

  parseColor(colorString) {
    if (colorString.startsWith('hsl')) {
      const match = colorString.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/);
      if (match) {
        const h = parseFloat(match[1]);
        const s = parseFloat(match[2]);
        const l = parseFloat(match[3]);
        return this.hslToRgb(h, s, l);
      }
    }
    return [1, 1, 1, 1]; // default white
  }

  drawSquare(x, y, size, color) {
    this.gl.useProgram(this.program);
    
    // Set uniforms
    this.gl.uniform2f(this.resolutionLocation, this.canvas.width, this.canvas.height);
    this.gl.uniform2f(this.cameraLocation, this.cameraX, this.cameraY);
    this.gl.uniform1f(this.scaleLocation, this.cameraScale);
    
    const rgb = this.parseColor(color);
    this.gl.uniform4f(this.colorLocation, rgb[0], rgb[1], rgb[2], rgb[3]);
    
    // Create square vertices centered at (x, y) with size
    const halfSize = size / 2;
    const positions = new Float32Array([
      x - halfSize, y - halfSize,
      x + halfSize, y - halfSize,
      x - halfSize, y + halfSize,
      x - halfSize, y + halfSize,
      x + halfSize, y - halfSize,
      x + halfSize, y + halfSize,
    ]);
    
    // Set up attributes
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, positions, this.gl.DYNAMIC_DRAW);
    this.gl.enableVertexAttribArray(this.positionLocation);
    this.gl.vertexAttribPointer(this.positionLocation, 2, this.gl.FLOAT, false, 0, 0);
    
    // Draw
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 6);
  }

  drawGridLine(x1, y1, x2, y2, color) {
    this.gl.useProgram(this.program);
    
    this.gl.uniform2f(this.resolutionLocation, this.canvas.width, this.canvas.height);
    this.gl.uniform2f(this.cameraLocation, this.cameraX, this.cameraY);
    this.gl.uniform1f(this.scaleLocation, this.cameraScale);
    
    const rgb = this.parseColor(color);
    this.gl.uniform4f(this.colorLocation, rgb[0], rgb[1], rgb[2], rgb[3]);
    
    const positions = new Float32Array([x1, y1, x2, y2]);
    
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, positions, this.gl.DYNAMIC_DRAW);
    this.gl.enableVertexAttribArray(this.positionLocation);
    this.gl.vertexAttribPointer(this.positionLocation, 2, this.gl.FLOAT, false, 0, 0);
    
    this.gl.lineWidth(1);
    this.gl.drawArrays(this.gl.LINES, 0, 2);
  }

  clear() {
    this.gl.clearColor(0.067, 0.067, 0.067, 1.0); // #111111
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  renderGrid(gridSize = 100) {
    // Calculate visible grid bounds
    const halfWidth = this.canvas.width / (2 * this.cameraScale);
    const halfHeight = this.canvas.height / (2 * this.cameraScale);
    
    const minX = Math.floor((this.cameraX - halfWidth) / gridSize) * gridSize;
    const maxX = Math.ceil((this.cameraX + halfWidth) / gridSize) * gridSize;
    const minY = Math.floor((this.cameraY - halfHeight) / gridSize) * gridSize;
    const maxY = Math.ceil((this.cameraY + halfHeight) / gridSize) * gridSize;
    
    // Draw vertical lines
    for (let x = minX; x <= maxX; x += gridSize) {
      this.drawGridLine(x, minY, x, maxY, 'rgba(100, 100, 100, 0.15)');
    }
    
    // Draw horizontal lines
    for (let y = minY; y <= maxY; y += gridSize) {
      this.drawGridLine(minX, y, maxX, y, 'rgba(100, 100, 100, 0.15)');
    }
  }

  render(players) {
    this.clear();
    
    // Draw grid first
    this.renderGrid(100);
    
    // Draw players
    players.forEach(player => {
      this.drawSquare(player.x, player.y, player.size || 20, player.color || '#ffffff');
    });
  }
}
