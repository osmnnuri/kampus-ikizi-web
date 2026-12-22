// Tüm yüzeyler araziye MapLibre tarafından giydirilir. Ölçüler 38,33° enleminde metredir.
window.IkizZemin = (() => {
  // Yakın çizgileri tek geometride tut. Pafta dışındaki gruplar topluca elenir.
  const features = [], gruplar = new Map();
  for (const [tur, coordinates] of window.IKIZ_PEYZAJ) {
    if (tur === 'roadDash' || tur === 'parkLine') {
      const [x,y] = coordinates[0];
      const key = tur + ':' + Math.floor(x*400) + ':' + Math.floor(y*400);
      if (!gruplar.has(key)) {
        const lines = [];
        gruplar.set(key, lines);
        features.push({type:'Feature', properties:{tur}, geometry:{type:'MultiLineString', coordinates:lines}});
      }
      gruplar.get(key).push(coordinates);
    } else {
      const type = Array.isArray(coordinates[0][0]) ? 'Polygon' : 'LineString';
      features.push({type:'Feature', properties:{tur}, geometry:{type, coordinates}});
    }
  }
  const kaynak = { type:'geojson', data:{type:'FeatureCollection', features}, tolerance:0.06, maxzoom:20, buffer:96 };
  const renk = {
    grass: '#8aa777', garden: '#7e9d6f', wood: '#708f65', orchard: '#b6bb7d', farmland: '#c7b781',
    parking: '#68737b', plaza: '#d5c9b4', playground: '#cf946e', pitch: '#629e80', tennis: '#568b91',
    track:'#b96649', soccer: '#559561', basketball: '#b97350', volleyball: '#bd8a69', mow: '#63a06b',
    sidewalk: '#d2d3cc', curb: '#929693', road: '#454e59',
    avlu:'#b5b4b1', entry:'#d6cbbb', path:'#d8c6a9', bike:'#7faaa7',
    apron: '#cec7b9', pembe: '#c58a81',
  };
  const metre = w => ['interpolate', ['exponential', 2], ['zoom'], 12, ['*', 0.0668, w], 21, ['*', 34.18, w]];
  const filtre = tur => ['==', ['get', 'tur'], tur];
  const tip = tur => ['in', ['get','tur'], ['literal',tur]];
  const cizgi = (id, source, filter, color, width, minzoom = 0, paint = {}) => ({
    id, type: 'line', source, minzoom, ...(filter ? { filter } : {}),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': metre(width), ...paint },
  });
  const boya = (id, turler) => ({
    id, source:'peyzaj', type:'fill', filter:tip(turler),
    paint: { 'fill-color':['match',['get','tur'], ...turler.flatMap(k => [k,renk[k]]), '#bbc18b'] },
  });
  const katmanlar = [
    boya('meydan',['plaza']),
    boya('bitki',['farmland','grass','wood','garden','orchard']),
    boya('pist',['track']),
    boya('sert',['parking','playground','pitch','tennis','soccer','basketball','volleyball']),
    boya('bicim',['mow']),
    cizgi('saha','peyzaj',filtre('sportLine'),'#f9f8e8',.19,15),
    cizgi('park','peyzaj',filtre('parkLine'),'#e8e6db',.13,16),
    boya('bina-tasi',['apron']),
    boya('giris',['entry','avlu']),
    boya('yaya',['path']),
    boya('bisiklet',['bike']),
    boya('kaldirim',['sidewalk']),
    boya('bordur',['curb']),
    boya('asfalt',['road']),
    cizgi('kenar','peyzaj',filtre('roadEdge'),'#e0e1d9',.12,15,{'line-opacity':.73}),
    cizgi('serit','peyzaj',filtre('roadDash'),'#f3edda',.16,15,{'line-opacity':.86}),
    boya('pembe-yol',['pembe']),
    cizgi('pembe-derz','peyzaj',filtre('joint'),'#ecd0b4',.18,16),
    cizgi('pembe-serit','peyzaj',filtre('stripe'),'#f6d790',.32,15),
    // Analiz katmanlarında zemin doygunluğunu azalt, gece de aynı yüzeyleri koru.
    {id:'zemin-ton',type:'background',paint:{'background-color':'#07162f','background-opacity':0}},
  ];
  function kur() {
    // Yalnızca paketlenmiş sayısal kotlar. Android file:// için fetch gerekmez.
    maplibregl.addProtocol('kampuskot', async ({ url }) => {
      const key = url.slice('kampuskot://'.length);
      const veri = window.IKIZ_KOT[key];
      if (!veri) throw new Error('Kot paftası bulunamadı: '+key);
      const b = atob(veri), bytes = new Uint8Array(b.length);
      for (let i=0;i<b.length;i++) bytes[i]=b.charCodeAt(i);
      return {data: bytes.buffer};
    });
  }
  // Dikişsiz ve tekrarlanabilir çok ölçekli malzeme dokusu. Haritaya sabitlenir.
  function doku(m) {
    const size=512, data=new Uint8Array(size*size*4);
    let seed=4423;
    const uniform=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)-.5;
    const field=new Float32Array(size*size);
    const ease=t=>t*t*(3-2*t);
    for (const [count,weight] of [[4,36],[8,28],[16,22],[32,14],[64,13],[128,12],[256,14],[512,19]]) {
      const noise=Float32Array.from({length:count*count},uniform);
      const val=(x,y)=>noise[(y%count)*count+(x%count)];
      for (let j=0;j<size;j++) {
        const y=j*count/size, b=Math.floor(y), v=ease(y-b);
        for (let i=0;i<size;i++) {
          const x=i*count/size, a=Math.floor(x), u=ease(x-a);
          const z0=val(a,b)*(1-u)+val(a+1,b)*u;
          const z1=val(a,b+1)*(1-u)+val(a+1,b+1)*u;
          field[j*size+i]+=(z0*(1-v)+z1*v)*weight;
        }
      }
    }
    for (let i=0;i<field.length;i++) {
      const f=field[i];
      data.set(f>0 ? [221,220,159,Math.min(106,f*2.65)] : [28,62,49,Math.min(90,-f*2.3)],4*i);
    }
    m.addImage('ot',{width:size,height:size,data});
    // Derzler ve ince granül. Görüş uzaklaştığında düz renge karışır.
    const tas=new Uint8Array(size*size*4);
    for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
      const derz=j%16===0 || (i+16*(Math.floor(j/16)%2))%32===0;
      const f=uniform();
      tas.set(derz ? [65,44,36,65] : f>0 ? [255,251,245,f*52] : [56,49,42,-f*42],(j*size+i)*4);
    }
    m.addImage('tas',{width:size,height:size,data:tas},{pixelRatio:2});
    m.addLayer({id:'doseme',type:'fill',source:'peyzaj',filter:tip(['pembe','apron']),
      paint:{'fill-pattern':'tas','fill-opacity':['interpolate',['linear'],['zoom'],16,0,19,.76]}},'pembe-serit');
    m.addLayer({id:'doku',type:'fill',source:'sinir',paint:{'fill-pattern':'ot','fill-opacity':.86}},'sert');
  }
  return { metre, kaynak, katmanlar, kur, doku };
})();
