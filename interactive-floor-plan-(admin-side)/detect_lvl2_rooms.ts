import * as fs from 'fs';
import { PNG } from 'pngjs';

interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  area: number;
}

try {
  const png = PNG.sync.read(fs.readFileSync('./src/assets/images/floor_plan_lvl2.png'));
  console.log(`Successfully loaded LVL2 PNG: ${png.width}x${png.height}`);

  // Let's analyze transparent components at a scale to be fast and noise-tolerant.
  const scale = 2; // scale of 2 means we work with 1684x1628
  const sw = Math.floor(png.width / scale);
  const sh = Math.floor(png.height / scale);

  // Mark 1 if transparent (a < 50), 0 if opaque/wall (a >= 50)
  const grid = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let transparentCount = 0;
      let total = 0;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const ox = x * scale + dx;
          const oy = y * scale + dy;
          if (ox < png.width && oy < png.height) {
            const idx = (oy * png.width + ox) * 4;
            const a = png.data[idx+3];
            if (a < 50) {
              transparentCount++;
            }
            total++;
          }
        }
      }
      // If majority of the block is transparent, mark it as 1
      if (transparentCount / total > 0.5) {
        grid[y * sw + x] = 1;
      }
    }
  }

  // Find connected components
  const visited = new Uint8Array(sw * sh);
  const components: BoundingBox[] = [];

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (grid[y * sw + x] === 1 && visited[y * sw + x] === 0) {
        let minX = x, maxX = x, minY = y, maxY = y;
        let area = 0;

        const queue: [number, number][] = [[x, y]];
        visited[y * sw + x] = 1;

        // Keep track if it touches the outer border of the image
        let touchesBorder = false;

        while (queue.length > 0) {
          const [cx, cy] = queue.shift()!;
          area++;

          if (cx === 0 || cx === sw - 1 || cy === 0 || cy === sh - 1) {
            touchesBorder = true;
          }

          minX = Math.min(minX, cx);
          maxX = Math.max(maxX, cx);
          minY = Math.min(minY, cy);
          maxY = Math.max(maxY, cy);

          const dirs = [[0,1], [0,-1], [1,0], [-1,0]];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 0 && nx < sw && ny >= 0 && ny < sh) {
              const idx = ny * sw + nx;
              if (grid[idx] === 1 && visited[idx] === 0) {
                visited[idx] = 1;
                queue.push([nx, ny]);
              }
            }
          }
        }

        // We only want components that do NOT touch the border, and are within a certain size range
        if (!touchesBorder) {
          components.push({
            minX: minX * scale,
            minY: minY * scale,
            maxX: maxX * scale,
            maxY: maxY * scale,
            area: area * scale * scale
          });
        }
      }
    }
  }

  console.log(`Found ${components.length} isolated transparent regions.`);
  
  // Sort regions by area descending and print top ones
  components.sort((a, b) => b.area - a.area);
  console.log("Top 30 components by area:");
  console.dir(components.slice(0, 30));

} catch (e) {
  console.error(e);
}
