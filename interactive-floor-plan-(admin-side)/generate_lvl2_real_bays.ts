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

  const scale = 2; // work at half resolution for speed & noise reduction
  const sw = Math.floor(png.width / scale);
  const sh = Math.floor(png.height / scale);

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
      if (transparentCount / total > 0.5) {
        grid[y * sw + x] = 1;
      }
    }
  }

  const visited = new Uint8Array(sw * sh);
  const rawComponents: BoundingBox[] = [];

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (grid[y * sw + x] === 1 && visited[y * sw + x] === 0) {
        let minX = x, maxX = x, minY = y, maxY = y;
        let area = 0;

        const queue: [number, number][] = [[x, y]];
        visited[y * sw + x] = 1;
        let touchesBorder = false;

        while (queue.length > 0) {
          const [cx, cy] = queue.shift()!;
          area++;

          if (cx <= 5 || cx >= sw - 6 || cy <= 5 || cy >= sh - 6) {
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

        const width_raw = (maxX - minX + 1) * scale;
        const height_raw = (maxY - minY + 1) * scale;
        const area_raw = area * scale * scale;

        // Filters:
        // - Do not touch borders
        // - Width, height should be at least 30px (to exclude text elements, small lines, single letters, dots)
        // - Area should not be huge (exclude corridors / outside) - say area < 250,000 pixels
        // - Width, height should be reasonably small (e.g. max 1200px)
        if (!touchesBorder && width_raw >= 30 && height_raw >= 30 && area_raw < 220000 && width_raw < 1000 && height_raw < 1000) {
          rawComponents.push({
            minX: minX * scale,
            minY: minY * scale,
            maxX: maxX * scale,
            maxY: maxY * scale,
            area: area_raw
          });
        }
      }
    }
  }

  console.log(`Detected ${rawComponents.length} isolated room-like components.`);

  // Let's sort components top-to-bottom, left-to-right
  // We can group them by horizontal "rows" of Y position (say bucketed to Y rounded to nearest 80px)
  const bucketed = rawComponents.map(c => {
    const centerY = (c.minY + c.maxY) / 2;
    const bucket = Math.round(centerY / 100) * 100;
    return { c, centerY, bucket };
  });

  // Sort by Y bucket first, then within the bucket sort by X
  bucketed.sort((a, b) => {
    if (Math.abs(a.bucket - b.bucket) >= 150) {
      return a.bucket - b.bucket; // significant Y difference
    }
    const centerX_A = (a.c.minX + a.c.maxX) / 2;
    const centerX_B = (b.c.minX + b.c.maxX) / 2;
    return centerX_A - centerX_B;
  });

  const F2_IMAGE_WIDTH = 3368;
  const F2_IMAGE_HEIGHT = 3257;

  const bays = bucketed.map((item, index) => {
    const c = item.c;
    const num = index + 1;
    // Format Unit code: e.g. Unit 201, Unit 202, etc. (zero-padded)
    const codeNum = 200 + num;
    const code = `Unit ${codeNum}`;
    const name = `Commercial Bay ${codeNum}`;

    // SVG coordinates
    const sx = parseFloat(((c.minX / F2_IMAGE_WIDTH) * 1000).toFixed(1));
    const sy = parseFloat(((c.minY / F2_IMAGE_HEIGHT) * 967).toFixed(1));
    const sw_svg = parseFloat((((c.maxX - c.minX + 1) / F2_IMAGE_WIDTH) * 1000).toFixed(1));
    const sh_svg = parseFloat((((c.maxY - c.minY + 1) / F2_IMAGE_HEIGHT) * 967).toFixed(1));

    // Dynamic status allocation
    const statuses = ['available', 'reserved', 'occupied'];
    // Let's make ~75% available, ~12% reserved, ~13% occupied
    let status = 'available';
    const rand = (index * 17) % 100;
    if (rand < 13) status = 'occupied';
    else if (rand < 25) status = 'reserved';

    const areaSqM = Math.max(50, Math.round(c.area * 0.039));

    return {
      id: `bay-lvl2-${num}`,
      code,
      name,
      x: sx,
      y: sy,
      w: sw_svg,
      h: sh_svg,
      status,
      areaSqM,
      floor: '2nd'
    };
  });

  console.log(`Generated ${bays.length} Level 2 bays.`);
  console.dir(bays.slice(0, 15));

  fs.writeFileSync('lvl2_real_detected.json', JSON.stringify(bays, null, 2));
  console.log('Successfully wrote to lvl2_real_detected.json!');

} catch (e) {
  console.error(e);
}
