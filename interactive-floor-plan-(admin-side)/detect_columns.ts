import * as fs from 'fs';
import { PNG } from 'pngjs';

interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const data = fs.readFileSync('./src/assets/images/floor_plan.png');
const png = PNG.sync.read(data);

console.log(`Successfully loaded PNG: ${png.width}x${png.height}`);

// We want to detect small square areas.
// Let's sample colors first to see what values are inside columns vs background.
// We'll print some random samples of grey pixels (where R, G, B are similar and < 200, but not pure white).
let darkPixels = 0;
let greys = 0;

// Let's find coordinates of dark or grey pixels.
// Let's create a 2D grid of black/grey levels to detect compact filled or outlined squares.
// We can scale the image down, say by a factor of 4, to make the computation super fast and denoise.
const scale = 4;
const sw = Math.floor(png.width / scale);
const sh = Math.floor(png.height / scale);
const grid = new Uint8Array(sw * sh); // 1 for dark/grey pixel, 0 for white

for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    // Check original pixels in the block
    let isDark = false;
    let rSum = 0, gSum = 0, bSum = 0, count = 0;
    
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        const ox = x * scale + dx;
        const oy = y * scale + dy;
        if (ox < png.width && oy < png.height) {
          const idx = (oy * png.width + ox) * 4;
          const r = png.data[idx];
          const g = png.data[idx + 1];
          const b = png.data[idx + 2];
          const a = png.data[idx + 3];

          // CAD drawings tend to have white backgrounds (R>240, G>240, B>240)
          // and columns can be dark (R < 150) or filled grey (e.g. R,G,B around 120-220, but not white).
          // Let's check if there is a grey or dark pixel.
          if (a > 50) { 
            rSum += r;
            gSum += g;
            bSum += b;
            count++;
          }
        }
      }
    }
    
    if (count > 0) {
      const avgR = rSum / count;
      const avgG = gSum / count;
      const avgB = bSum / count;
      
      // Let's detect grey pixels. Columns in the CAD plan are filled grey or black
      // Let's classify pixels that are significantly darker than the standard background.
      const brightness = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
      if (brightness < 180) { // Dark or solid grey
        grid[y * sw + x] = 1;
      }
    }
  }
}

// Now let's do a connected component analysis to find square-like grids!
const visited = new Uint8Array(sw * sh);
const components: Rect[] = [];

for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    if (grid[y * sw + x] === 1 && visited[y * sw + x] === 0) {
      // BFS/DFS to find all connected dark pixels
      let minX = x, maxX = x, minY = y, maxY = y;
      const queue: [number, number][] = [[x, y]];
      visited[y * sw + x] = 1;
      let size = 0;

      while (queue.length > 0) {
        const [cx, cy] = queue.shift()!;
        size++;

        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);

        // 4-way check
        const directions = [
          [0, 1], [0, -1], [1, 0], [-1, 0]
        ];
        for (const [dx, dy] of directions) {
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

      const w = (maxX - minX + 1) * scale;
      const h = (maxY - minY + 1) * scale;
      const aspect = w / h;

      // Columns in the drawing are likely:
      // - Around 12 to 35 pixels wide/high (representing structural columns in 3368x4244 space)
      // - Square-shaped (aspect ratio between 0.8 and 1.2)
      // - Area of the component should correspond to a column box (size > 5 scale units, i.e. ~20px size)
      if (w >= 10 && w <= 65 && h >= 10 && h <= 65 && aspect >= 0.75 && aspect <= 1.35) {
        components.push({
          minX: minX * scale,
          minY: minY * scale,
          maxX: maxX * scale,
          maxY: maxY * scale
        });
      }
    }
  }
}

console.log(`Detected ${components.length} candidate square column structures.`);

// Let's filter columns that are too close to each other
const finalColumns: { x: number, y: number, w: number, h: number }[] = [];
for (const comp of components) {
  const x = Math.round((comp.minX + comp.maxX) / 2);
  const y = Math.round((comp.minY + comp.maxY) / 2);
  const w = comp.maxX - comp.minX + 1;
  const h = comp.maxY - comp.minY + 1;

  // Avoid duplicates
  const isDuplicate = finalColumns.some(c => Math.abs(c.x - x) < 15 && Math.abs(c.y - y) < 15);
  if (!isDuplicate) {
    finalColumns.push({ x, y, w, h });
  }
}

// Map them to 1000x1250 SVG coordinates!
// image size: 3368 x 4244
// SVG viewbox: 1000 x 1250
const mappedColumns = finalColumns.map((col, index) => {
  const svgX = parseFloat(((col.x / 3368) * 1000).toFixed(1));
  const svgY = parseFloat(((col.y / 4244) * 1250).toFixed(1));
  const svgW = parseFloat(((col.w / 3368) * 1000).toFixed(1));
  const svgH = parseFloat(((col.h / 4244) * 1250).toFixed(1));
  return {
    id: `col-${index + 1}`,
    x: svgX,
    y: svgY,
    w: Math.max(svgW, 10), // Ensure visible interactive size
    h: Math.max(svgH, 10)
  };
});

console.log(`Mapped ${mappedColumns.length} columns to SVG viewport.`);
console.dir(mappedColumns.slice(0, 30));

fs.writeFileSync('./detected_columns.json', JSON.stringify(mappedColumns, null, 2));
console.log(`Saved coordinates to detected_columns.json`);
