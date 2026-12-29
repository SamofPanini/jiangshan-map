// node gcp.js <repo> <mode>: mode = lr:<value-json> | mm:<k> ; writes a mutated copy of provenance and runs validate in-process
const path=require('path'),fs=require('fs');const repo=process.argv[2];const mode=process.argv[3];
const {validate}=require(path.join(repo,'scripts/sam/check_provenance.js'));
const crypto=require('crypto');
const dataP=path.join(repo,'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson');const buf=fs.readFileSync(dataP);
const m=JSON.parse(fs.readFileSync(path.join(repo,'data/sam/huanghe1938/provenance_v3.json'),'utf8'));
const set=Object.values(m.gcp_sets)[0];
const R=6371008.8,rad=Math.PI/180;function gc(a,b,c,d){const p1=a*rad,p2=c*rad,dp=(c-a)*rad,dl=(d-b)*rad;const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
if(mode.startsWith('lr:')) set.points[0].wikidata_recheck.value.lastrevid=JSON.parse(mode.slice(3));
if(mode.startsWith('mm:')){const k=+mode.slice(3);for(let i=0;i<k;i++){const v=set.points[i].wikidata_recheck.value;v.wikidata_lat=v.repo_lat+0.001;v.wikidata_lon=v.repo_lon;v.dlat_arcsec=Math.abs(v.wikidata_lat-v.repo_lat)*3600;v.dlon_arcsec=0;v.diff_m=gc(v.repo_lat,v.repo_lon,v.wikidata_lat,v.wikidata_lon);v.verdict='mismatch';}}
const r=validate(m,JSON.parse(buf.toString('utf8')),{dataSha:crypto.createHash('sha256').update(buf).digest('hex'),dataReal:fs.realpathSync(dataP),requireComplete:false});
console.log(mode,'errors',r.errors.length,r.errors.map(e=>e.code).join(','));
