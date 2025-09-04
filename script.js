// v4.6-HQ — 9:16/16:9/1:1, quadrado centrado, MP4 (FFmpeg wasm), qualidade máxima
const $ = (s)=>document.querySelector(s);
const canvas = $("#stage");
const ctx = canvas.getContext("2d");

const form = $("#controlsForm");
const btnStop = $("#btnStop");
const aDownload = $("#downloadLink");
const recNote = $("#recNote");
const btnExport = $("#btnExportFrames");
const framesZipLink = $("#framesZipLink");
const btnExportMp4 = $("#btnExportMp4");
const mp4Link = $("#mp4Link");
const mp4PresetSel = $("#mp4Preset");

const inputCity = $("#cityInput");
const inputAspect = $("#aspect");
const inputSpeed = $("#speedInput");
const inputMaskSlide = $("#maskSlide");
const inputTrans = $("#transitionSec");
const inputTotal = $("#totalSec");
const inputFinalFade = $("#finalFade");
const inputFiles = $("#fileInput");
const inputFPS = $("#fpsInput");
const inputImgType = $("#imgType");
const recordToggle = $("#recordToggle");
const autoDL = $("#autoDL");

let W = canvas.width, H = canvas.height;
let SQ = Math.min(W,H), SQR = null;
let imgs = [];
let startTime = 0, rafId = null;
let recorder = null, recordedChunks = [];

function setAspect(aspect){
  if(aspect==="9:16"){ W=1080; H=1920; }
  else if(aspect==="16:9"){ W=1920; H=1080; }
  else { W=1080; H=1080; }
  canvas.width = W; canvas.height = H;
  SQ = Math.min(W,H);
  const side = SQ;
  const x = (W - side)/2;
  const y = (H - side)/2;
  SQR = { x, y, w: side, h: side, r: Math.round(side*0.02) };
}
setAspect(inputAspect.value);
inputAspect.addEventListener("change", ()=> setAspect(inputAspect.value));

function withSquareContext(draw){
  ctx.save();
  const {x,y,w,h,r} = SQR;
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r);
  ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r);
  ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
  ctx.clip();

  ctx.translate(x,y);
  const s = w / SQ;
  ctx.scale(s,s);

  draw(ctx);
  ctx.restore();
}
function drawImageCoverSquare(img, alpha=1, ctx2=ctx){
  if(!img) return;
  ctx2.save();
  ctx2.globalAlpha = alpha;
  const iw = img.width, ih = img.height;
  const s = Math.max(SQ/iw, SQ/ih);
  const dw = iw*s, dh = ih*s;
  const dx = (SQ - dw)/2, dy = (SQ - dh)/2;
  ctx2.drawImage(img, dx, dy, dw, dh);
  ctx2.restore();
}
function measureFont(text, base=180, limitRatio=0.9, ctx2=ctx){
  let fs = base;
  ctx2.save();
  ctx2.font = `900 ${fs}px system-ui, Arial`;
  while(ctx2.measureText(text).width > SQ*limitRatio && fs > 40){
    fs -= 4;
    ctx2.font = `900 ${fs}px system-ui, Arial`;
  }
  ctx2.restore();
  return fs;
}
function drawTextMask(text, alpha=1, ctx2=ctx){
  ctx2.save();
  ctx2.globalAlpha = alpha;
  const fs = measureFont(text, 180, 0.9, ctx2);
  ctx2.font = `900 ${fs}px system-ui, Arial`;
  ctx2.fillStyle = "#fff";
  ctx2.textAlign = "center";
  ctx2.textBaseline = "middle";
  ctx2.fillText(text, SQ/2, SQ/2);
  ctx2.restore();
}

// Recorder (.webm) — bitrate alto para HQ
function canRecord(){ return typeof MediaRecorder!=="undefined" && "captureStream" in canvas; }
function startRecording(totalSec,fps){
  if(!recordToggle.checked) return;
  if(!canRecord()){ recNote.classList.remove("hidden"); return; }
  recNote.classList.add("hidden");
  const stream = canvas.captureStream(fps);
  // bitrate alto para melhor qualidade
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" :
               (MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm");
  recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
  recordedChunks = [];
  recorder.ondataavailable = e => { if(e.data?.size) recordedChunks.push(e.data); };
  recorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: recorder.mimeType || "video/webm" });
    aDownload.href = URL.createObjectURL(blob);
    aDownload.classList.remove("hidden");
    if($("#autoDL").checked){ setTimeout(()=> aDownload.click(), 50); }
  };
  recorder.start();
  setTimeout(()=>{ if(recorder && recorder.state!=="inactive") recorder.stop(); }, totalSec*1000 + 1200);
}
const stopRecording = () => { if(recorder && recorder.state!=="inactive") recorder.stop(); };

function drawFrameAt(t, params){
  const { text, speedMs, maskSlide, transitionSec, totalSec, finalFade } = params;
  const tMaskEnd = maskSlide;
  const tTransEnd = tMaskEnd + transitionSec;
  const tFadeStart = Math.max(totalSec - finalFade, tTransEnd);
  const idx = Math.floor((t*1000) / speedMs) % Math.max(imgs.length,1);
  const img = imgs[idx];

  ctx.fillStyle = "#000"; ctx.fillRect(0,0,W,H);

  withSquareContext((c)=>{
    if(img) drawImageCoverSquare(img, 1, c);

    if(t <= tMaskEnd){
      c.globalCompositeOperation = "destination-in";
      drawTextMask(text, 1, c);
      c.globalCompositeOperation = "source-over";
    } else if(t <= tTransEnd){
      const pr = (t - tMaskEnd) / Math.max(0.001, transitionSec);
      c.globalCompositeOperation = "destination-in";
      drawTextMask(text, 1 - pr, c);
      c.globalCompositeOperation = "source-over";
      c.save();
      c.globalAlpha = 1 - pr;
      c.fillStyle = "#000";
      c.fillRect(0,0,SQ,SQ);
      c.restore();
    } else if(t >= tFadeStart){
      const fp = (t - tFadeStart) / Math.max(0.001, (totalSec - tFadeStart));
      c.fillStyle = `rgba(0,0,0,${Math.min(1, fp)})`;
      c.fillRect(0,0,SQ,SQ);
    }
  });
}
function renderLive(params, now){
  const t = (now - startTime)/1000;
  drawFrameAt(t, params);
  if(t < params.totalSec){ rafId = requestAnimationFrame(ts => renderLive(params, ts)); }
  else { stopRecording(); }
}

// ZIP (STORE)
const CRC_TABLE = (()=>{let c,t=new Uint32Array(256);for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0;}return t;})();
function crc32(buf){let c=0xffffffff;for(let i=0;i<buf.length;i++){c=CRC_TABLE[(c^buf[i])&255]^(c>>>8);}return (c^0xffffffff)>>>0;}
function strBytes(s){return new TextEncoder().encode(s);}function u32(n){return new Uint8Array([n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255]);}function u16(n){return new Uint8Array([n&255,(n>>>8)&255]);}
function cat(parts){let L=parts.reduce((a,b)=>a+b.length,0),o=0,buf=new Uint8Array(L);for(const p of parts){buf.set(p,o);o+=p.length;}return buf;}
function makeZip(files){let locals=[],centrals=[],off=0;for(const f of files){const name=strBytes(f.name),data=f.data,crc=crc32(data);
  const local=cat([u32(0x04034b50),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data]);
  locals.push(local);
  centrals.push(cat([u32(0x02014b50),u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off),name]));
  off+=local.length;}
  const central=cat(centrals), local=cat(locals), end=cat([u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(central.length),u32(local.length),u16(0)]);
  return new Blob([local,central,end],{type:"application/zip"});}
async function exportFramesZIP(params){
  const fps = Math.max(24, Math.min(60, parseInt($("#fpsInput").value,10) || 30));
  const mime = $("#imgType").value || "image/png";
  const files=[], totalFrames=Math.ceil(params.totalSec*fps);
  for(let i=0;i<totalFrames;i++){
    const t=i/fps; drawFrameAt(t,params);
    const blob=await new Promise(res=>canvas.toBlob(res,mime,0.95));
    const buf=new Uint8Array(await blob.arrayBuffer());
    files.push({name:`frame_${String(i).padStart(5,"0")}.${mime.includes("png")?"png":"jpg"}`, data:buf});
  }
  const zipBlob=makeZip(files); const url=URL.createObjectURL(zipBlob);
  const framesZipLink=$("#framesZipLink"); framesZipLink.href=url; framesZipLink.classList.remove("hidden"); setTimeout(()=>framesZipLink.click(),50);
}

// MP4 via FFmpeg wasm (alta qualidade, CRF baixo)
let ffmpeg=null;
async function ensureFFmpeg(){
  if(ffmpeg) return ffmpeg;
  const { createFFmpeg } = await import('https://unpkg.com/@ffmpeg/ffmpeg@0.12.6/dist/ffmpeg.min.js');
  ffmpeg = createFFmpeg({ corePath:'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js', log:false });
  await ffmpeg.load(); return ffmpeg;
}
async function exportMP4(params){
  const fps = Math.max(24, Math.min(60, parseInt($("#fpsInput").value,10) || 30));
  const crf = parseInt($("#mp4Preset").value,10) || 18;
  const totalFrames = Math.ceil(params.totalSec * fps);
  const ff = await ensureFFmpeg();

  try { ff.FS('unlink','out.mp4'); } catch(e){}
  for(let i=0;i<totalFrames;i++){
    const t=i/fps; drawFrameAt(t,params);
    const blob=await new Promise(res=>canvas.toBlob(res,'image/png'));
    const buf=new Uint8Array(await blob.arrayBuffer());
    const name=`frame_${String(i).padStart(5,'0')}.png`; try{ff.FS('unlink',name);}catch(e){}
    ff.FS('writeFile',name,buf);
  }
  await ff.run(
    '-framerate', String(fps),
    '-i', 'frame_%05d.png',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-preset', 'slow',
    '-crf', String(crf),
    '-movflags', '+faststart',
    'out.mp4'
  );
  const data = ff.FS('readFile','out.mp4');
  const url = URL.createObjectURL(new Blob([data.buffer], {type:'video/mp4'}));
  const link=$("#mp4Link"); link.href=url; link.classList.remove('hidden'); if($("#autoDL").checked){ setTimeout(()=>link.click(),50); }
}

// UI
form.addEventListener("submit", async (e)=>{
  e.preventDefault();
  cancelAnimationFrame(rafId); stopRecording();
  aDownload.classList.add("hidden"); recNote.classList.add("hidden");
  framesZipLink.classList.add("hidden"); mp4Link.classList.add("hidden");
  ctx.fillStyle="#000"; ctx.fillRect(0,0,canvas.width,canvas.height);

  if(!inputFiles.files.length) return alert("Seleciona fotos primeiro.");
  imgs = await Promise.all(Array.from(inputFiles.files).map(async f=>{
    const url=URL.createObjectURL(f); const bmp=await createImageBitmap(await (await fetch(url)).blob()); return bmp;
  }));

  const params = {
    text: inputCity.value.trim() || "Cidade",
    speedMs: Math.max(10, parseInt(inputSpeed.value,10) || 100),
    maskSlide: Math.max(0.3, parseFloat(inputMaskSlide.value) || 1.4),
    transitionSec: Math.max(0.3, parseFloat(inputTrans.value) || 0.8),
    totalSec: Math.max(5, parseFloat(inputTotal.value) || 10),
    finalFade: Math.max(0.3, parseFloat(inputFinalFade.value) || 1.2),
  };

  startTime = performance.now();
  const fps = Math.max(24, Math.min(60, parseInt(inputFPS.value,10) || 30));
  startRecording(params.totalSec, fps);
  rafId = requestAnimationFrame(ts => renderLive(params, ts));

  $("#btnExportFrames").onclick = async ()=>{ $("#btnExportFrames").disabled = true; try{ await exportFramesZIP(params); } finally{ $("#btnExportFrames").disabled=false; } };
  $("#btnExportMp4").onclick = async ()=>{ $("#btnExportMp4").disabled = true; try{ await exportMP4(params); } finally{ $("#btnExportMp4").disabled=false; } };
});
btnStop.addEventListener("click", ()=>{ stopRecording(); cancelAnimationFrame(rafId); });

// init
ctx.fillStyle="#000"; ctx.fillRect(0,0,canvas.width,canvas.height);
