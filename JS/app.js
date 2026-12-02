function notify(message){const toast=document.querySelector('#toast');toast.textContent=message;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500);}
function saveContact(){const lines=['BEGIN:VCARD','VERSION:3.0','N:Londoño Gómez;Edilberto;;;','FN:Edilberto Londoño Gómez','ORG:Impresión Makarron','TEL;TYPE=CELL,VOICE:+573122242930','ADR;TYPE=WORK:;;Carrera 2 # 19-39;Cali;Valle del Cauca;;Colombia','NOTE:Impresión offset en maquila. El cliente aporta papel y planchas.','END:VCARD'];const blob=new Blob([lines.join('\r\n')+'\r\n'],{type:'text/vcard;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='Impresion-Makarron.vcf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Contacto listo para guardar.');}
for(const id of ['vcard','vcard-secondary'])document.getElementById(id).addEventListener('click',saveContact);
document.querySelector('#share').addEventListener('click',async()=>{if(!/^https?:$/.test(location.protocol)){notify('Comparte desde la eCARD publicada.');return;}const url=location.origin+location.pathname;try{if(navigator.share){await navigator.share({title:'Impresión Makarron',text:'Impresión offset en maquila en Cali',url});return;}}catch(e){if(e.name==='AbortError')return;}try{await navigator.clipboard.writeText(url);notify('Enlace copiado.');}catch(e){window.prompt('Copia el enlace de la eCARD:',url);}});
const c=document.querySelector('#carousel');for(const [id,dir] of [['prev',-1],['next',1]])document.getElementById(id).addEventListener('click',()=>c.scrollBy({left:dir*(c.firstElementChild.offsetWidth+18),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('reveal-in');o.unobserve(e.target)}}),{threshold:.1});document.querySelectorAll('.lxl-segment,.lxl-banner,.lxl-contact-card').forEach(e=>o.observe(e))}
const mv=document.querySelector('#media-view');document.querySelectorAll('.media-enlarge').forEach(b=>b.addEventListener('click',()=>{const im=b.querySelector('img'),out=mv.querySelector('img');out.src=im.src;out.alt=im.alt;mv.querySelector('figcaption').textContent=im.alt;mv.showModal()}));const videos=[...document.querySelectorAll('.technical-media video')];
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');

// Align the slide before Tab enters the video. Chromium can retain native
// control positions from when the video was clipped by the carousel.
c.addEventListener('keydown',event=>{
  if(event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey)return;
  const card=event.target.closest('.bike-card');
  if(!card)return;
  const video=event.shiftKey
    ? (event.target.matches('.bike-body a') ? card.querySelector('video') : null)
    : (event.target.matches('.bike-body a') ? card.nextElementSibling?.querySelector('video') : null);
  if(!video)return;
  const {left,right}=video.getBoundingClientRect();
  const viewport=c.getBoundingClientRect();
  if(left>=viewport.left&&right<=viewport.right)return;
  video.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  if(event.shiftKey)return;
  event.preventDefault();
  requestAnimationFrame(()=>{
    if(document.activeElement!==event.target)return;
    // Refresh the native bar after scrolling, leaving playback state intact.
    video.controls=false;
    requestAnimationFrame(()=>{
      video.controls=true;
      if(document.activeElement===event.target)video.focus({preventScroll:true});
    });
  });
});

const topbar=document.querySelector('.topbar');
const mobileNav=document.querySelector('.mobile-nav');
document.addEventListener('focusin',({target})=>{
  if(!target.closest('main, footer')||!target.matches(':focus-visible'))return;
  requestAnimationFrame(()=>{
    if(document.activeElement!==target)return;
    const {top,bottom}=target.getBoundingClientRect();
    const navTop=mobileNav.getClientRects().length?mobileNav.getBoundingClientRect().top:innerHeight;
    if(top<topbar.getBoundingClientRect().bottom||bottom>navTop){
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    }
  });
});
const visible=new Map(),manualPaused=new WeakSet(),autoPausing=new WeakSet();
function pauseAuto(v){if(!v.paused){autoPausing.add(v);v.pause();}}
function syncVideos(){for(const v of videos){if(document.hidden || (visible.get(v)||0)<.5){pauseAuto(v);if((visible.get(v)||0)<.5)manualPaused.delete(v);}else if(!reduceMotion.matches&&!manualPaused.has(v)&&v.paused){v.muted=true;v.play().catch(()=>{});}}}
for(const v of videos){v.muted=true;v.addEventListener('pause',()=>{if(autoPausing.has(v))autoPausing.delete(v);else if((visible.get(v)||0)>=.5)manualPaused.add(v);});v.addEventListener('play',()=>manualPaused.delete(v));}
if('IntersectionObserver' in window){const videoObserver=new IntersectionObserver(entries=>{for(const e of entries)visible.set(e.target,e.intersectionRatio);syncVideos();},{threshold:[0,.5,1]});videos.forEach(v=>videoObserver.observe(v));document.addEventListener('visibilitychange',syncVideos);reduceMotion.addEventListener('change',()=>{if(reduceMotion.matches)videos.forEach(pauseAuto);else syncVideos();});}



/* Makarron v1.1 - rotacion cada 3 segundos */
(()=>{
    const track=document.getElementById('carousel');
    const toggle=document.getElementById('carousel-rotation');
    const section=document.getElementById('motos');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');

    if(!track||!toggle||!section)return;

    let paused=motion.matches;
    let hovering=false;
    let inView=false;
    let lastInteraction=0;
    let touching=false;

    function render(){
        toggle.textContent=paused?'Reanudar':'Pausar';
        toggle.setAttribute(
            'aria-label',
            paused
            ?'Reanudar rotación automática'
            :'Pausar rotación automática'
        );
    }

    toggle.addEventListener('click',()=>{
        paused=!paused;
        lastInteraction=Date.now();
        render();
    });

    track.addEventListener('pointerenter',e=>{
        if(e.pointerType==='mouse')hovering=true;
    });

    track.addEventListener('pointerleave',()=>{
        hovering=false;
    });

    track.addEventListener('pointerdown',()=>{
        touching=true;
        lastInteraction=Date.now();
    });

    for(const event of ['pointerup','pointercancel']){
        window.addEventListener(event,()=>{
            touching=false;
        });
    }

    section.addEventListener('pointerdown',()=>{
        lastInteraction=Date.now();
    });

    section.addEventListener('keydown',()=>{
        lastInteraction=Date.now();
    });

    section.addEventListener('focusin',e=>{
        if(e.target!==toggle){
            paused=true;
            render();
        }
    });

    motion.addEventListener('change',()=>{
        if(motion.matches)paused=true;
        render();
    });

    if('IntersectionObserver' in window){
        const observer=new IntersectionObserver(entries=>{
            inView=entries[0].isIntersecting;
        },{threshold:0.1});

        observer.observe(track);
    }

    setInterval(()=>{
        const focused=document.activeElement;

        if(
            paused||
            hovering||
            touching||
            !inView||
            document.hidden||
            (section.contains(focused)&&focused!==toggle)||
            Date.now()-lastInteraction<3000
        )return;

        const cards=[...track.querySelectorAll('.bike-card')];
        if(cards.length<2)return;

        const limit=track.scrollWidth-track.clientWidth;
        if(limit<=2)return;

        const step=cards[1].offsetLeft-cards[0].offsetLeft;

        track.scrollTo({
            left:track.scrollLeft>=limit-4
                ?0
                :Math.min(track.scrollLeft+step,limit),
            behavior:motion.matches?'instant':'smooth'
        });
    },3000);

    render();
})();
