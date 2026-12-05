// Tileable wood grain and woven surface maps for the Blender vertices, generated once per export.
import sharp from 'sharp';

const resolution = 128;
const recipes = {
  wood: { period:.75, normal:.28 },
  fabric: { period:.19, normal:.42 },
  carpet: { period:.32, normal:.52 },
};

function height(kind, x, y) {
  const u = x * Math.PI * 2 / resolution;
  const v = y * Math.PI * 2 / resolution;
  if (kind === 'wood') {
    const bend = .9 * Math.sin(v) + .40 * Math.sin(v * 3 + u);
    return .5 + .26 * Math.sin(9*u + bend) + .12 * Math.cos(29*u + 5*bend) + .07 * Math.cos(51*u + bend);
  }
  const warp = Math.sin(u * 32), weft = Math.sin(v * 32);
  const twist = Math.cos(u * 8 + v * 8);
  return .5 + .20 * (twist > 0 ? warp : weft) + .12 * warp * weft +
    (kind === 'carpet' ? .11 * Math.sin(7*u + 5*v) : .05 * twist);
}

async function bake(kind) {
  const color = Buffer.alloc(resolution * resolution * 3);
  const normal = Buffer.alloc(color.length);
  for (let y = 0; y < resolution; y++) for (let x = 0; x < resolution; x++) {
    const i = (y*resolution + x)*3;
    const h = height(kind,x,y);
    const shade = Math.round(190 + h*63);
    color.fill(shade,i,i+3);
    normal[i] = Math.round(128 + 65 * (height(kind,x-1,y)-height(kind,x+1,y)));
    normal[i+1] = Math.round(128 + 65 * (height(kind,x,y-1)-height(kind,x,y+1)));
    normal[i+2] = 252;
  }
  const png = bytes => sharp(bytes,{raw:{width:resolution,height:resolution,channels:3}}).png().toBuffer();
  return Promise.all([png(color),png(normal)]);
}

const baked = new Map();
export async function addSurfaceMaps(doc) {
  const buffer = doc.getRoot().listBuffers()[0];
  for (const material of doc.getRoot().listMaterials()) {
    const name = material.getName();
    const recipe = recipes[name];
    if (!recipe) continue;
    if (!baked.has(name)) baked.set(name,await bake(name));
    const [color,normal] = baked.get(name).map((png,i) => doc.createTexture(name+(i?'-normal':'-grain'))
      .setImage(png).setMimeType('image/png'));
    material.setBaseColorTexture(color).setNormalTexture(normal).setNormalScale(recipe.normal);
    for (const mesh of doc.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMaterial() !== material) continue;
      const pos = primitive.getAttribute('POSITION'), norm = primitive.getAttribute('NORMAL');
      const uv = new Float32Array(pos.getCount()*2);
      for (let i=0; i<pos.getCount(); i++) {
        const [x,y,z] = pos.getElement(i,[]);
        const [nx,ny,nz] = norm.getElement(i,[]).map(Math.abs);
        const coordinates = ny >= nx && ny >= nz ? [x,z] : nx > nz ? [z,y] : [x,y];
        uv.set(coordinates.map(n=>n/recipe.period),2*i);
      }
      primitive.setAttribute('TEXCOORD_0',doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buffer));
    }
  }
}
