  // Work with backing-canvas coordinates, independent of the CSS display size.
  const touchPoints=new Map();
  let touchStart=null,touchPrevious=null,touchMoved=false,touchMultiple=false,pinchStart=null;
  let ignoreArticleClickUntil=0;
  const articlePoint=(clientX,clientY)=>{
    const r=canvas.getBoundingClientRect();
    const w=canvas.clientWidth||r.width,h=canvas.clientHeight||r.height;
    return {x:(clientX-r.left-canvas.clientLeft)*canvas.width/w,
            y:(clientY-r.top-canvas.clientTop)*canvas.height/h};
  };
  const screenPoint=e=>({x:e.clientX,y:e.clientY});
  const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const toCanvas=p=>articlePoint(p.x,p.y);
  const panBetween=(oldPoint,newPoint)=>{
    const a=toCanvas(oldPoint),b=toCanvas(newPoint);
    articlePan.x-=(b.x-a.x)/articleCam.zoom;
    articlePan.y-=(b.y-a.y)/articleCam.zoom;
    draw();
  };
  function beginPinch(){
    const [a,b]=[...touchPoints.values()];
    const center=toCanvas(midpoint(a,b));
    pinchStart={distance:Math.max(1,distance(a,b)),zoom:articleZoom,
      anchor:{x:articleCam.x+center.x/articleCam.zoom,y:articleCam.y+center.y/articleCam.zoom}};
    touchMoved=true;touchMultiple=true;
  }
  function movePinch(){
    if(!pinchStart||touchPoints.size<2)return;
    const [a,b]=[...touchPoints.values()];
    const center=toCanvas(midpoint(a,b));
    const next=Math.max(.5,Math.min(4,pinchStart.zoom*distance(a,b)/pinchStart.distance));
    const nextScale=articleCam.zoom*next/articleZoom;
    // Keep the world point under the midpoint of the two fingers fixed.
    const centerX=articleCam.x+canvas.width/(2*articleCam.zoom);
    const centerY=articleCam.y+canvas.height/(2*articleCam.zoom);
    const nextX=centerX-canvas.width/(2*nextScale),nextY=centerY-canvas.height/(2*nextScale);
    articlePan.x+=pinchStart.anchor.x-(nextX+center.x/nextScale);
    articlePan.y+=pinchStart.anchor.y-(nextY+center.y/nextScale);
    articleZoom=next;updateZoomLabel();draw();
  }
  canvas.onpointerdown=e=>{
    if(e.pointerType==='touch'||e.pointerType==='pen'){
      e.preventDefault();
      const p=screenPoint(e);
      touchPoints.set(e.pointerId,p);
      canvas.setPointerCapture(e.pointerId);
      ignoreArticleClickUntil=performance.now()+800;
      if(touchPoints.size===1){touchStart=p;touchPrevious=p;touchMoved=false;touchMultiple=false;pinchStart=null;}
      else if(touchPoints.size===2)beginPinch();
      return;
    }
    if(e.button!==1)return;
    e.preventDefault();panPointer=e.pointerId;touchPrevious=screenPoint(e);canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(touchPoints.has(e.pointerId)){
      e.preventDefault();const p=screenPoint(e);
      touchPoints.set(e.pointerId,p);
      if(touchPoints.size>=2){movePinch();return;}
      if(!touchPrevious)touchPrevious=p;
      if(!touchMoved&&touchStart&&distance(touchStart,p)<6)return;
      touchMoved=true;panBetween(touchPrevious,p);touchPrevious=p;
      return;
    }
    if(panPointer===e.pointerId){
      e.preventDefault();const p=screenPoint(e);panBetween(touchPrevious,p);touchPrevious=p;
    }
  };
  canvas.onpointerup=canvas.onpointercancel=e=>{
    if(touchPoints.has(e.pointerId)){
      e.preventDefault();
      const tap=e.type==='pointerup'&&touchPoints.size===1&&!touchMoved&&!touchMultiple;
      touchPoints.delete(e.pointerId);
      if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
      ignoreArticleClickUntil=performance.now()+800;
      pinchStart=null;
      if(touchPoints.size===0){
        touchStart=null;touchPrevious=null;
        if(tap)activateArticleInput(e.clientX,e.clientY);
      }else if(touchPoints.size===1){
        touchPrevious=[...touchPoints.values()][0];touchStart=touchPrevious;touchMoved=true;
      }else beginPinch();
      return;
    }
    if(panPointer===e.pointerId){panPointer=null;touchPrevious=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}
  };
  canvas.onlostpointercapture=e=>{
    if(touchPoints.has(e.pointerId)){
      touchPoints.delete(e.pointerId);touchMultiple=true;touchMoved=true;pinchStart=null;
      if(touchPoints.size===1)touchPrevious=[...touchPoints.values()][0];
      else if(touchPoints.size>=2)beginPinch();
      else{touchStart=null;touchPrevious=null;}
    }
    if(panPointer===e.pointerId){panPointer=null;touchPrevious=null;}
  };
