// Azimuth increases clockwise from true north. Radial distance is zenith angle.
// This is a compass looking down, not a mirrored view looking up.
export function polarPoint({azimuth, elevation}) {
  const angle = azimuth * Math.PI / 180;
  const radius = 108 * (1 - elevation / 90);
  return [135 + radius * Math.sin(angle), 135 - radius * Math.cos(angle)];
}

export function dopplerShift(sample, megahertz) {
  return sample.doppler * megahertz * 1000; // kHz
}

// Pick a pass with both crossings in the forecast. Keep the earlier pass on a tie.
export function highestPass(passes, start) {
  const limit=start+48*3600000;
  return passes.reduce((best,pass,i)=>{
    if (pass.clippedStart || pass.clippedEnd || pass.start<start || pass.end>limit) return best;
    return best<0 || pass.peak.elevation>passes[best].peak.elevation ? i : best;
  },-1);
}

const vhf=145.8;
function uhfFrequency(norad,signal) {
  return norad===25544 && signal==='sstv' ? 437.55 : 437.8;
}

// These editorial dates control the notice only. They are not transmission times.
const noticeExpiry=Date.UTC(2027,0,8);
export function showHolidayNotice(now) {
  return now >= Date.UTC(2026,11,23) && now < noticeExpiry;
}

function signed(khz) {
  const value=Math.abs(khz).toFixed(2);
  return (value==='0.00' ? '' : khz>0 ? '+' : '−')+value+' kHz';
}

export function samplesCSV(points, {NORAD_CAT_ID, EPOCH}, signal) {
  const uhf=uhfFrequency(NORAD_CAT_ID,signal);
  const khz=Math.round(uhf*1000);
  const header='norad_id,epoch_utc,sample_utc,azimuth_deg,elevation_deg,range_km,'+
    `shift_145800_khz,receive_145800_mhz,shift_${khz}_khz,receive_${khz}_mhz`;
  const rows=points.map(point=>[
    NORAD_CAT_ID, EPOCH, new Date(point.time).toISOString(),
    (Math.round(point.azimuth*100)%36000/100).toFixed(2),point.elevation.toFixed(2),point.range.toFixed(2),
    ...[vhf,uhf].flatMap(freq=>{
      const shift=dopplerShift(point,freq);
      return [shift.toFixed(3),(freq+shift/1000).toFixed(6)];
    })
  ].join(','));
  return [header,...rows,''].join('\r\n');
}

function shape(name, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

function drawPath(container, samples, description) {
  const chart = shape('svg', {viewBox:'0 0 270 270', role:'img', 'aria-label':description});
  const xy = (azimuth,elevation) => polarPoint({azimuth,elevation});
  for (const elevation of [0,30,60]) {
    chart.append(shape('circle', {cx:135, cy:135, r:108 - 1.2*elevation, class:'ring'}));
    if (elevation) {
      const [x,y]=xy(310, elevation);
      chart.append(shape('text', {x, y:y+4, class:'ring-tick'}, elevation+'°'));
    }
  }
  for (let bearing=0; bearing<360; bearing+=15) {
    const [x1,y1]=xy(bearing,0), [x2,y2]=xy(bearing, bearing%45===0 ? 90 : 4);
    chart.append(shape('line', {x1,y1,x2,y2,class:'radial'}));
  }
  for (const [i,letter] of ['N','E','S','W'].entries()) {
    const [x,y]=xy(i*90,-12);
    chart.append(shape('text', {x, y:y+5, class:'cardinal'}, letter));
  }
  const coords = samples.map(polarPoint);
  chart.append(shape('circle', {cx:135,cy:135,r:2,fill:'#bbd3f5'}),
    shape('polyline', {points:coords.join(' '), class:'trajectory'}));
  const [x,y] = coords[0];
  chart.append(shape('circle',{cx:x,cy:y,r:5,class:'start-mark'}));
  const dot = shape('g',{class:'cursor'});
  dot.append(shape('circle',{cx:0,cy:0,r:12,fill:'#ffd171',opacity:.22}),
    shape('circle',{cx:0,cy:0,r:6,fill:'#ffd171',stroke:'#17274e','stroke-width':2}));
  const trail=shape('polyline',{class:'trail'});
  chart.append(trail,dot);
  container.replaceChildren(chart);
  return i=>{
    dot.setAttribute('transform','translate('+coords[i]+')');
    trail.setAttribute('points',coords.slice(0,i+1).join(' '));
  };
}

function drawDoppler(container, points, uhf) {
  const first=points[0], last=points.at(-1);
  const x=p=>1000*(p.time-first.time)/Math.max(1,last.time-first.time);
  const chart=shape('svg',{viewBox:'0 0 1000 120',preserveAspectRatio:'none',role:'img'});
  const summaries=[];
  for (const y of [0,30,60,90,120]) {
    chart.append(shape('line',{x1:0,x2:1000,y1:y,y2:y,class:y===60?'baseline':'grid'}));
  }
  for (const [mhz,band] of [[vhf,'vhf'],[uhf,'uhf']]) {
    const path=points.map(p=>[x(p),60-5*dopplerShift(p,mhz)]);
    chart.append(shape('polyline',{points:path.join(' '),class:band}));
    summaries.push(mhz+' MHz from '+signed(dopplerShift(first,mhz))+' to '+signed(dopplerShift(last,mhz)));
  }
  chart.setAttribute('aria-label','Predicted Doppler shift over this pass. '+summaries.join('. '));
  const cursor=shape('line',{y1:-4,y2:124,class:'sample-line'});
  chart.append(cursor);
  container.replaceChildren(chart);
  return point=>{
    const at=x(point);
    cursor.setAttribute('x1',at);
    cursor.setAttribute('x2',at);
  };
}

// Only the selected pass has a replay. Each position comes directly from
// an orbit sample. The clock and radio example use that same instant.
export function createPreview({el, clock, date, short, through, sky, direction, degrees, duration, tentative, preferHigh}) {
  const menu=el('path-choice'), seek=el('seek'), play=el('play');
  const signal=el('uhf-signal');
  const updateNotice=()=>{el('sstv-event').hidden=!showHolidayNotice(Date.now());};
  updateNotice();
  if (!el('sstv-event').hidden) setTimeout(updateNotice,noticeExpiry-Date.now());
  document.addEventListener('visibilitychange',updateNotice);
  let tracks=[], timer, config, radioMode, paint;
  function pause() {
    clearInterval(timer);
    timer=null;
    delete play.dataset.playing;
    play.textContent=Number(seek.value)===Number(seek.max) ? '↻ Replay' : 'Play path';
  }
  function hide() {
    pause();
    menu.replaceChildren();
    el('track').hidden=true;
    el('samples-csv').onclick=null;
    paint=null;
    tracks=[];
  }
  function show(sampleIndex=0) {
    const {pass,span}=tracks[menu.selectedIndex];
    const points=pass.samples.filter(p=>p.time>=span.start && p.time<=span.end);
    const first=points[0], last=points.at(-1);
    const course=direction(first.azimuth)+' → '+direction(last.azimuth);
    const peak=degrees(span.peak.elevation);
    const move=drawPath(el('compass'),points,'Predicted compass path '+course+', reaching '+peak+' above the horizon.');
    const iss=config.target.omm.NORAD_CAT_ID===25544;
    el('path-day').textContent=(iss?'ISS':config.target.name)+' · '+date(first.time)+
      (pass.clippedStart ? ' · pass underway' : pass.clippedEnd ? ' · ends beyond forecast' : '');
    el('path-time').textContent=clock(first.time)+' – '+through(first.time,last.time);
    el('path-peak').textContent=course+' · '+duration(span)+' · peak '+peak;
    el('path-limit').hidden=!tentative(config.target.omm.EPOCH,span.end);
    seek.max=String(points.length-1);
    seek.value=String(sampleIndex);
    pause();
    el('doppler').hidden=!radioMode;
    const selectedSignal=signal.value;
    const uhf=uhfFrequency(config.target.omm.NORAD_CAT_ID,selectedSignal);
    let moveCursor;
    if (radioMode) {
      el('iss-signal').hidden=!iss;
      el('sstv-note').hidden=!iss || selectedSignal!=='sstv';
      el('uhf-label').textContent=uhf.toFixed(3)+' MHz';
      el('doppler-heading').textContent=(iss ? 'ISS examples' : 'Hypothetical signals')+' · Doppler shift (kHz)';
      moveCursor=drawDoppler(el('curve'),points,uhf);
      el('time-start').textContent=clock(first.time);
      el('time-end').textContent=through(first.time,last.time);
      const nearest=points.reduce((best,p,i)=>p.range<points[best].range ? i : best,0);
      for (const [id,index] of [['start',0],['near',nearest],['end',points.length-1]]) {
        el('jump-'+id).onclick=()=>{
          seek.value=String(index);
          pause();
          paint();
        };
      }
      el('samples-csv').onclick=()=>{
        const csv=samplesCSV(points,config.target.omm,selectedSignal);
        const href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
        const stamp=new Date(first.time).toISOString().slice(0,19).replaceAll(':','');
        const download='doppler-'+config.target.omm.NORAD_CAT_ID+'-'+stamp+'Z'+(iss && selectedSignal==='sstv'?'-sstv':'')+'.csv';
        Object.assign(document.createElement('a'),{href,download}).click();
        setTimeout(()=>URL.revokeObjectURL(href),5000);
      };
    }
    paint=()=>{
      const i=Number(seek.value);
      move(i);
      const point=points[i];
      const utc=new Date(point.time).toISOString();
      const dateUTC=utc.slice(0,10)+' '+utc.slice(11,19)+' UTC';
      const local=through(first.time,point.time);
      el('sample-time').textContent=config.timezone==='UTC' ? dateUTC : local+' · '+dateUTC;
      el('point').textContent='Face '+sky(point)+' · '+degrees(point.elevation)+' up';
      el('distance').textContent=Math.round(point.range).toLocaleString('en-CA')+' km away · '+
        (point.doppler>0 ? 'approaching' : point.doppler<0 ? 'receding' : 'steady range');
      const summary=[local,el('point').textContent,el('distance').textContent];
      if (radioMode) {
        moveCursor(point);
        for (const [mhz,suffix] of [[vhf,''],[uhf,'-uhf']]) {
          const khz=dopplerShift(point,mhz);
          el('shift'+suffix).textContent='Doppler '+signed(khz);
          el('receiver'+suffix).textContent='Predicted RX '+(mhz+khz/1000).toFixed(5)+'\u00a0MHz';
          summary.push(mhz+' MHz shifted by '+signed(khz));
        }
      }
      seek.setAttribute('aria-valuetext',summary.join(', '));
    };
    paint();
  }
  menu.onchange=()=>{preferHigh=false; show();};
  signal.onchange=()=>{if (radioMode && tracks.length) show(seek.value);};
  play.onclick=()=>{
    if (timer) return pause();
    if (!paint) return;
    if (seek.value===seek.max) seek.value='0';
    paint();
    play.dataset.playing='';
    play.textContent='Ⅱ Pause';
    timer=setInterval(()=>{
      seek.stepUp();
      paint();
      if (seek.value===seek.max) pause();
    },100);
  };
  seek.oninput=()=>{pause(); paint?.();};
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
  return {
    hide,
    render(view, settings, visible, windows) {
      hide();
      if (!view.length) return;
      config=settings;
      radioMode=!visible;
      tracks=view.flatMap(pass=>(visible ? windows(pass) : [pass]).map(span=>({pass,span})));
      menu.replaceChildren(...tracks.map(({span},i)=>new Option(
        (i===0?'Next · ':'')+short(span.start)+' · '+clock(span.start)+' · '+degrees(span.peak.elevation), i)));
      const best=radioMode ? highestPass(view,config.start) : -1;
      const highest=el('highest');
      highest.hidden=best<0;
      if (best>=0) {
        const hours=Math.min(48,Math.round((config.end-config.start)/3600000));
        highest.textContent='Highest in '+hours+' h';
        highest.title='Select the highest complete pass in the next '+hours+' hours';
        highest.onclick=()=>{preferHigh=true; menu.selectedIndex=best; show();};
        if (preferHigh) menu.selectedIndex=best;
      }
      el('track').hidden=false;
      show();
    },
    select(pass) {
      const i=tracks.findIndex(item=>item.pass===pass);
      if (i<0) return;
      preferHigh=false;
      menu.selectedIndex=i;
      show();
      menu.focus({preventScroll:true});
      el('track').scrollIntoView({block:'start'});
    }
  };
}
