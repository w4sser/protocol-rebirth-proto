// Spatial overview in world coordinates, refreshed only when pause opens.
export function archipelagoDepthMapSVG(level,depth,player){
  const floors=level.floors??[],pad=8;
  const minX=Math.min(...floors.map(f=>f.x-f.w/2))-pad,minZ=Math.min(...floors.map(f=>f.z-f.d/2))-pad;
  const width=Math.max(...floors.map(f=>f.x+f.w/2))-minX+pad,height=Math.max(...floors.map(f=>f.z+f.d/2))-minZ+pad;
  const rects=floors.map(f=>`<rect class="${f.dir?'map-bridge':'map-island'} ${(f.depthLink?f.depthAreaTo<=depth.zone:f.depthArea<depth.zone||depth.clearedZones.includes(f.depthArea))?'map-cleared':''} ${!f.dir&&Math.abs(player.x-f.x)<=f.w/2&&Math.abs(player.z-f.z)<=f.d/2?'map-current':''}" x="${f.x-f.w/2}" y="${f.z-f.d/2}" width="${f.w}" height="${f.d}" rx="${f.dir?0:2}"/>`).join('');
  const exit=level.depthExits.find(e=>e.depthArea===depth.zone);
  const doors=level.doors.filter(d=>d.depth&&d.locked).map(d=>`<circle class="map-locked" cx="${d.x}" cy="${d.z}" r="2.5"><title>SEALED: clear area or hack terminal</title></circle>`).join('');
  const labels=[1,2,3].map(n=>{const f=level.rooms.find(r=>r.depthArea===n);return `<text x="${f.x}" y="${f.z}" text-anchor="middle">AREA ${n}</text>`;}).join('');
  return `<div class="archipelago-depth-map"><svg role="img" aria-label="Islands, bridges, player and current lit pier extract" viewBox="${minX} ${minZ} ${width} ${height}">${rects}${labels}${doors}<circle class="map-extract" data-extract-area="${depth.zone}" cx="${exit.x}" cy="${exit.z}" r="3"><title>EXTRACT LIT: pier</title></circle><circle class="map-player" cx="${player.x}" cy="${player.z}" r="2"><title>YOU</title></circle></svg><small>CYAN: EXTRACT LIT / WHITE: YOU<br>AMBER: PASSED / CORAL: SEALED</small></div>`;
}
