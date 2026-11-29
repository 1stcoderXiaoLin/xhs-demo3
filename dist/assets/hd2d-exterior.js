(function () {
  'use strict';
  var app = window.StickerRoom, Model = app.HD2DModel;
  // 建筑外壳使用一楼世界坐标；面片按材质分组，拾取盒用于门窗和庭院交互。
  function build(state, options) {
    var opaque = [], glow = [], glass = [], hits = [], floor = options.floor || 1, outside = options.mode === 'outside';
    var levels = outside ? 1 : floor, night = state.mood === 'night' || state.mood === 'rain';
    function face(points, tile, color, group, uv, colors) { (group === 'glass' ? glass : group === 'glow' ? glow : opaque).push({ points: points, tile: tile, color: color || [1,1,1,1], uv: uv, colors: colors }); }
    function box(x,y,z,w,h,d,tile,color) {
      var l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2,t=y+h,c=color||[1,1,1,1];
      face([[l,y,f],[r,y,f],[r,t,f],[l,t,f]],tile,c);face([[r,y,b],[l,y,b],[l,t,b],[r,t,b]],tile,c);
      face([[l,y,b],[l,y,f],[l,t,f],[l,t,b]],tile,c.map(function(v,i){return i<3?v*.83:v;}));
      face([[r,y,f],[r,y,b],[r,t,b],[r,t,f]],tile,c.map(function(v,i){return i<3?v*.92:v;}));
      face([[l,t,f],[r,t,f],[r,t,b],[l,t,b]],tile,c);
      face([[l,y,b],[r,y,b],[r,y,f],[l,y,f]],tile,c);
    }
    function planeWall(side,a,y,b,t,tile,color,group) {
      var p = side === 'south' ? [[a,y,2.02],[b,y,2.02],[b,t,2.02],[a,t,2.02]] : side === 'north' ? [[b,y,-2.02],[a,y,-2.02],[a,t,-2.02],[b,t,-2.02]] : side === 'east' ? [[2.22,y,b],[2.22,y,a],[2.22,t,a],[2.22,t,b]] : [[-2.22,y,a],[-2.22,y,b],[-2.22,t,b],[-2.22,t,a]];
      face(p,tile,color,group);
    }
    // 正面窗按拱顶轮廓切开墙体，窗格连续映射；底部窗台连接墙厚，夜间读取本层开灯状态。
    function frontWindow(left,right,base,win,arched) {
      var cx=(left+right)/2, radius=.43, bottom=base+.82, shoulder=base+1.8, top=shoulder+radius;
      planeWall('south',left,base,cx-radius,base+2.8,0);planeWall('south',cx+radius,base,right,base+2.8,0);
      planeWall('south',cx-radius,base,cx+radius,bottom,0);
      function pane(points){var uv=points.map(function(p){return [(p[0]-cx+radius)/(2*radius),1-(p[1]-bottom)/(top-bottom)];});face(points,win,undefined,'glow',uv);}
      pane([[cx-radius,bottom,2.025],[cx+radius,bottom,2.025],[cx+radius,shoulder,2.025],[cx-radius,shoulder,2.025]]);
      for(var n=0;n<12;n+=1){var x0=cx-radius+n*radius/6,x1=x0+radius/6,y0=arched?shoulder+Math.sqrt(Math.max(0,radius*radius-Math.pow(x0-cx,2))):top,y1=arched?shoulder+Math.sqrt(Math.max(0,radius*radius-Math.pow(x1-cx,2))):top;
        face([[x0,y0,2.02],[x1,y1,2.02],[x1,base+2.8,2.02],[x0,base+2.8,2.02]],0);
        pane([[x0,shoulder,2.025],[x1,shoulder,2.025],[x1,y1,2.025],[x0,y0,2.025]]);
        face([[x0,y0-.035,2.04],[x1,y1-.035,2.04],[x1,y1+.035,2.04],[x0,y0+.035,2.04]],15);
      }
      [cx-radius,cx+radius].forEach(function(x){box(x,bottom,2.04,.065,shoulder-bottom,.1,15);});
      box(cx,bottom-.07,2.10,1.02,.1,.28,15);
    }
    // 光晕圆心最亮、边缘透明；使用顶点透明度渐变，不新增大纹理。
    function halo(x,y,z,size,ground) {
      var center=[x,y,z];
      for(var n=0;n<16;n+=1){var a=n*Math.PI/8,b=(n+1)*Math.PI/8;
        function p(t){return ground?[x+Math.cos(t)*size,y,z+Math.sin(t)*size]:[x+Math.cos(t)*size,y+Math.sin(t)*size,z];}
        face([center,p(a),p(b),center],null,[1,.76,.32,.22],'glow',null,[[1,.76,.32,.22],[1,.76,.32,0],[1,.76,.32,0],[1,.76,.32,.22]]);
      }
    }
    // 两个坡面和山墙组成实体瓦顶，烟囱跟随最高的普通楼层。
    function roof(x,y,z,w,d,tile) {
      var l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2,peak=y+.85;
      face([[l,y,f],[r,y,f],[r,peak,z],[l,peak,z]],tile);
      face([[r,y,b],[l,y,b],[l,peak,z],[r,peak,z]],tile,[.8,.8,.8,1]);
      face([[l,y,b],[l,y,f],[l,peak,z],[l,peak,z]],0);face([[r,y,f],[r,y,b],[r,peak,z],[r,peak,z]],0);
    }
    // 街区远端使用纯色地面与天空雾色衔接，近处门廊保留石板铺装，避免拉伸单张石纹。
    face([[-30,-.13,30],[30,-.13,30],[30,-.13,-30],[-30,-.13,-30]],null,[.79,.73,.63,1]);
    box(0,-.12,0,5.1,.10,4.7,5);box(0,-.12,2.9,5.1,.10,1.8,5);
    box(0,-.18,3.9,1.4,.12,.5,5);box(0,-.08,2.15,1.35,.13,.6,15);
    // 邻舍只使用简单壳体和纹理窗；万事屋入口独立返回热点，不接入打工奖励。
    [[-5.4,-.8,3.4,4.2,3.3],[5.4,-2.8,3.1,4.8,3],[-5.3,3.4,3,2.5,2.5]].forEach(function(v,n){
      box(v[0],-.1,v[1],v[2],v[3],v[4],6,n===1?[.82,.9,.9,1]:[1,1,1,1]);roof(v[0],v[3]-.1,v[1],v[2]+.3,v[4]+.3,1);
      if(n===2){face([[v[0]-1.25,1.6,v[1]+1.26],[v[0]+1.25,1.6,v[1]+1.26],[v[0]+1.25,2.2,v[1]+1.26],[v[0]-1.25,2.2,v[1]+1.26]],7,undefined,'glow');hits.push({kind:'jobs',min:[-6.8,0,2.1],max:[-3.8,2.5,4.7]});}
    });
    [-3.2,3.3].forEach(function(x){box(x,0,3.8,.09,2,.09,15,[.32,.38,.34,1]);box(x,1.9,3.8,.3,.4,.3,night?8:9);box(x,2.3,3.8,.38,.08,.38,1);});
    // 六组盆栽分布在街边，树冠使用低面数锥片，入口与门前摆件区域留空。
    [[-3.3,1.2],[3.4,1.1],[-7,-2],[7,-1.3],[-2.8,-4],[2.9,-4.5]].forEach(function(p,n){
      box(p[0],-.1,p[1],.52,.4,.52,15,[.75,.57,.42,1]);box(p[0],.25,p[1],.08,1,.08,15,[.52,.38,.25,1]);
      for(var tier=0;tier<3;tier+=1){var y=.55+tier*.32,r=.48-tier*.09;
        for(var leaf=0;leaf<6;leaf+=1){var a=leaf*Math.PI/3,b=(leaf+1)*Math.PI/3;face([[p[0]+Math.cos(a)*r,y,p[1]+Math.sin(a)*r],[p[0]+Math.cos(b)*r,y,p[1]+Math.sin(b)*r],[p[0],y+.65,p[1]],[p[0],y+.65,p[1]]],15,[.36+leaf*.025,.53+leaf*.02,.34,1]);}
      }
    });
    if(night){[-3.2,3.3].forEach(function(x){halo(x,2.12,3.99,.65,false);halo(x,-.105,3.8,1.45,true);});if(Model.lit(state,1))halo(0,2.22,2.88,1.1,false);}
    for(var f=1;f<=levels;f+=1){
      var base=(f-1)*3, current=!outside&&f===floor, lit=Model.lit(state,f), win=night&&lit?8:9;
      if(outside)hits.push({kind:'floor',floor:f,min:[-2.22,base,-2.02],max:[2.22,base+2.8,2.02]});
      // 玻璃花房采用下部护墙与框架，上部透明面另批排序；开关灯只改变本层窗内光。
      if(f===3){
        var frameColor=[.7,.7,.7,1];
        ['north','south','east','west'].forEach(function(side){
          if(current&&options.wallAlpha[side]<.05)return;
          var a=side==='north'||side==='south'?-2.22:-2.02,b=-a;
          planeWall(side,a,base,b,base+.7,0);
          for(var k=0;k<=4;k+=1){var q=a+(b-a)*k/4;planeWall(side,q-.025,base+.7,q+.025,base+2.8,1,frameColor);}
          planeWall(side,a,base+2.75,b,base+2.82,1);
          planeWall(side,a,base+.72,b,base+2.75,14,night&&lit?[1.6,1.25,.72,.55]:[1,1,1,.18],'glass');
        });
        // 花房背景摆放低面数花叶剪影，外景不加载三套完整室内家具。
        if(outside){box(-1.1,base,0,1,.5,.5,15);face([[-1.65,base+.4,.15],[-.55,base+.4,.15],[-.55,base+1.1,.15],[-1.65,base+1.1,.15]],11);}
      }else{
        ['north','south','east','west'].forEach(function(side){
          if(current&&options.wallAlpha[side]<.05)return;
          if(current)return;
          var a=side==='north'||side==='south'?-2.22:-2.02,b=-a,col=[1,1,1,current?options.wallAlpha[side]:1];
          if(side==='east'){
            // 东墙开口与室内 z=-1.05～0.75、y=.8～2.55 对齐，窗框内能看到实际窗景。
            planeWall(side,a,base,-1.05,base+2.8,0,col);planeWall(side,.75,base,b,base+2.8,0,col);
            planeWall(side,-1.05,base,.75,base+.8,0,col);planeWall(side,-1.05,base+2.55,.75,base+2.8,0,col);
            if(!current)planeWall(side,-1.05,base+.8,.75,base+2.55,win,undefined,'glow');
            // 窗洞四周连接内外墙，十二厘米进深形成可见窗台与侧壁。
            face([[2.1,base+.8,-1.05],[2.22,base+.8,-1.05],[2.22,base+.8,.75],[2.1,base+.8,.75]],15);
            face([[2.1,base+2.55,.75],[2.22,base+2.55,.75],[2.22,base+2.55,-1.05],[2.1,base+2.55,-1.05]],15);
            [-1.05,.75].forEach(function(z){face([[2.1,base+.8,z],[2.22,base+.8,z],[2.22,base+2.55,z],[2.1,base+2.55,z]],15);});
          }else if(side==='south'){
            frontWindow(a,-.65,base,win,f===1);frontWindow(.65,b,base,win,f===1);planeWall(side,-.65,base+2.3,.65,base+2.8,0,col);
            if(!current)planeWall(side,-.65,base,.65,base+2.3,f===1?3:win,undefined,f===1?null:'glow');
            if(f===1){face([[-.8,2.38,2.04],[.8,2.38,2.04],[.8,2.73,2.04],[-.8,2.73,2.04]],4);hits.push({kind:'door',floor:1,min:[-.65,0,2.02],max:[.65,2.3,2.07]});}
          }else planeWall(side,a,base,b,base+2.8,0,col);
        });
      }
      // 楼层边缘的窄顶面显示墙厚；下层实体楼板承托当前层。
      box(0,base-.12,0,4.45,.10,4.05,15);
      if(!current&&f<3)box(0,base+2.8,0,4.55,.16,4.15,15);
      else if(current) {
        // 隐墙断面留在地面；未隐藏墙的顶面展示十二厘米墙厚。
        box(0,base+(options.wallAlpha.north<.5?.02:2.78),-1.96,4.45,.04,.12,15);
        box(0,base+(options.wallAlpha.south<.5?.02:2.78),1.96,4.45,.04,.12,15);
        box(-2.16,base+(options.wallAlpha.west<.5?.02:2.78),0,.12,.04,3.8,15);
        box(2.16,base+(options.wallAlpha.east<.5?.02:2.78),0,.12,.04,3.8,15);
      }
    }
    // 阳台底板有实体厚度，栏杆采用细面片，减少全街区的三角形开销。
    if(levels>=2){box(0,2.95,2.35,3.1,.14,.85,15);for(var bar=0;bar<13;bar+=1){var bx=-1.45+bar*2.9/12;face([[bx-.015,3.09,2.78],[bx+.015,3.09,2.78],[bx+.015,3.72,2.78],[bx-.015,3.72,2.78]],15,[.25,.3,.27,1]);}box(0,3.7,2.78,3.1,.045,.045,15,[.25,.3,.27,1]);}
    if(levels>=2){[-1.52,1.52].forEach(function(x){box(x,3.7,2.38,.045,.045,.8,15,[.25,.3,.27,1]);for(var z=2.08;z<2.79;z+=.22)face([[x,3.09,z-.015],[x,3.09,z+.015],[x,3.72,z+.015],[x,3.72,z-.015]],15,[.25,.3,.27,1]);});}
    if(outside&&levels<3){roof(0,levels*3,0,4.85,4.5,1);box(1.35,levels*3+.4,-.8,.35,.9,.42,0);box(1.35,levels*3+1.3,-.8,.46,.12,.52,1);}
    if(levels===3&&(outside||options.mode==='inside')){
      var y=8.8;
      face([[-2.3,y,2.08],[2.3,y,2.08],[2.3,y+.7,0],[-2.3,y+.7,0]],14,[1,1,1,.2],'glass');
      face([[2.3,y,-2.08],[-2.3,y,-2.08],[-2.3,y+.7,0],[2.3,y+.7,0]],14,[1,1,1,.2],'glass');
      for(var rail=0;rail<=4;rail+=1){var rx=-2.3+rail*1.15;face([[rx-.025,y,2.08],[rx+.025,y,2.08],[rx+.025,y+.7,0],[rx-.025,y+.7,0]],1);face([[rx+.025,y,-2.08],[rx-.025,y,-2.08],[rx-.025,y+.7,0],[rx+.025,y+.7,0]],1);}
      box(0,9.48,0,4.65,.06,.06,1);
    }
    if(outside||floor>1){face([[-1.4,2.35,2.02],[1.4,2.35,2.02],[1.4,2.05,2.85],[-1.4,2.05,2.85]],2);face([[-1.4,1.92,2.85],[1.4,1.92,2.85],[1.4,2.05,2.85],[-1.4,2.05,2.85]],2);}
    state.house.homeItems.forEach(function(i){
      var m=Model.ITEMS[i.id],a=i.rot*Math.PI/180,w=m.w/2,dx=Math.cos(a)*w,dz=Math.sin(a)*w;
      face([[i.x-dx,0,i.z-dz],[i.x+dx,0,i.z+dz],[i.x+dx,m.h,i.z+dz],[i.x-dx,m.h,i.z-dz]],i.id==='window_box'?11:i.id==='porch_mailbox'?12:13);
      var hw=(i.rot%180?m.d:m.w)/2,hd=(i.rot%180?m.w:m.d)/2;
      hits.push({kind:'home',uid:i.uid,min:[i.x-hw,0,i.z-hd],max:[i.x+hw,m.h,i.z+hd]});
      if(options.selected===i.uid)box(i.x,.006,i.z,m.w+.06,.015,m.d+.06,15,[1,.75,.4,.6]);
    });
    return { opaque:opaque,glow:glow,glass:glass,hits:hits };
  }
  // 射线与各热点盒比较最近正向交点，返回大门、楼层或摆件，不穿过更近的楼体选背面对象。
  function pick(ray,hits){
    var nearest=null;
    hits.forEach(function(h){var lo=0,hi=Infinity;for(var a=0;a<3;a+=1){var d=ray.direction[a],o=ray.origin[a];if(Math.abs(d)<.000001){if(o<h.min[a]||o>h.max[a])return;}else{var t0=(h.min[a]-o)/d,t1=(h.max[a]-o)/d;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));}}if(hi>=lo&&hi>0&&(!nearest||lo<nearest.distance))nearest=Object.assign({distance:lo},h);});return nearest;
  }
  app.HD2DExterior={build:build,pick:pick};
}());
