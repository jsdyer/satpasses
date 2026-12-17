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

// Only the selected pass has a replay. Each position comes directly from
// an orbit sample. The clock and radio example use that same instant.
export function createPreview({el, clock, date, short, through, sky, direction, degrees, duration, tentative}) {
  const menu=el('path-choice'), seek=el('seek'), play=el('play');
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
    paint=null;
    tracks=[];
  }
  function show() {
    const {pass,span}=tracks[menu.selectedIndex];
    const points=pass.samples.filter(p=>p.time>=span.start && p.time<=span.end);
    const first=points[0], last=points.at(-1);
    const course=direction(first.azimuth)+' → '+direction(last.azimuth);
    const peak=degrees(span.peak.elevation);
    const move=drawPath(el('compass'),points,'Predicted compass path '+course+', reaching '+peak+' above the horizon.');
    el('path-day').textContent=date(first.time)+(pass.clippedStart ? ' · pass underway' : '');
    el('path-time').textContent=clock(first.time)+' – '+through(first.time,last.time);
    el('path-peak').textContent=course+' · '+duration(span)+' · peak '+peak;
    el('path-limit').hidden=!tentative(config.target.omm.EPOCH,span.end);
    seek.max=String(points.length-1);
    seek.value='0';
    pause();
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
      const shift=el('shift');
      shift.hidden=!radioMode;
      const khz=dopplerShift(point,145.8);
      shift.textContent='Doppler '+(khz>=0?'+':'−')+Math.abs(khz).toFixed(2)+' kHz at 145.800 MHz';
      const receiver=el('receiver');
      receiver.hidden=!radioMode;
      receiver.textContent=(config.target.omm.NORAD_CAT_ID===25544
        ? 'Example receive frequency · ' : 'Hypothetical signal · ')+(145.8+khz/1000).toFixed(5)+' MHz';
      seek.setAttribute('aria-valuetext',[local,el('point').textContent,el('distance').textContent,
        radioMode ? shift.textContent : ''].filter(Boolean).join(', '));
    };
    paint();
  }
  menu.onchange=show;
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
      el('track').hidden=false;
      show();
    },
    select(pass) {
      const i=tracks.findIndex(item=>item.pass===pass);
      if (i<0) return;
      menu.selectedIndex=i;
      show();
      menu.focus({preventScroll:true});
      el('track').scrollIntoView({block:'start'});
    }
  };
}
