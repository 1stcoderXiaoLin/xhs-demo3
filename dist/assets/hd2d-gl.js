(function () {
  'use strict';
  var app = window.StickerRoom, Model = app.HD2DModel, Tex = app.HD2DTextures;
  var PI = Math.PI;
  var SPOTS = [{ name: '门口', p: [.35, 1.38, 1.35] }, { name: '中央', p: [.4, 1.38, .4] }, { name: '窗前', p: [1.15, 1.38, .8] }];
  // 矩阵采用列优先顺序，与 WebGL uniformMatrix4fv 的输入一致。
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var n = Math.sqrt(dot(a, a)) || 1; return a.map(function (x) { return x / n; }); }
  // 合并投影与相机变换，所得矩阵把房间世界坐标直接映射到裁剪空间。
  function mul(a, b) {
    var out = new Float32Array(16);
    for (var c = 0; c < 4; c += 1) for (var r = 0; r < 4; r += 1) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return out;
  }
  // 从机位、注视点和上方向建立观察矩阵；镜像机位使用翻转后的上方向。
  function view(eye, target, up) {
    var z = norm(sub(eye, target)), x = norm(cross(up || [0, 1, 0], z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  }
  // 按画布宽高比建立投影；ortho 为非零时表示可见世界宽度，wide 为室内宽视角。
  function projection(aspect, ortho, wide) {
    if (ortho) { var w = ortho, h = w / aspect; return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / 39.95, 0, 0, 0, -40.05 / 39.95, 1]); }
    var f = wide && aspect < 1 ? aspect / Math.tan(80 * PI / 360) : Math.min(1, aspect / .72) / Math.tan(68 * PI / 360); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, -40.05 / 39.95, -1, 0, 0, -4 / 39.95, 0]);
  }
  // 将屏幕归一化坐标转成世界射线；墙面编辑用正交投影，环视和模型使用透视。
  function ray(camera, nx, ny, aspect) {
    var forward = norm(sub(camera.target, camera.eye)), right = norm(cross(forward, [0, 1, 0])), up = cross(right, forward);
    var factor = camera.ortho ? camera.ortho / 2 : (camera.lens ? 1 / camera.lens : camera.wide && aspect < 1 ? Math.tan(80 * PI / 360) / aspect : Math.tan(68 * PI / 360) / Math.min(1, aspect / .72)), origin = camera.eye.slice(), direction;
    if (camera.ortho) {
      for (var i = 0; i < 3; i += 1) origin[i] += right[i] * nx * factor + up[i] * ny * factor / aspect;
      direction = forward;
    } else direction = norm(forward.map(function (v, i) { return v + right[i] * nx * factor * aspect + up[i] * ny * factor; }));
    return { origin: origin, direction: direction };
  }
  // 求射线与指定平面的交点；平行或位于相机后方时返回 null。
  function plane(r, axis, value) {
    var d = r.direction[axis]; if (Math.abs(d) < .00001) return null;
    var t = (value - r.origin[axis]) / d; if (t < 0) return null;
    return { point: r.origin.map(function (v, i) { return v + r.direction[i] * t; }), distance: t };
  }
  // 取跨越 0° 的最短转角，例如从 359° 转到 1° 的增量为 2°。
  function angleDelta(from, to) { return ((to - from + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; }
  // 沿地板 y=0 翻转机位与注视点，供同一房间生成随视角变化的镜像纹理。
  function mirror(camera) { return { eye: [camera.eye[0], -camera.eye[1], camera.eye[2]], target: [camera.target[0], -camera.target[1], camera.target[2]], ortho: camera.ortho, wide: camera.wide }; }
  // 按各墙内侧的左右方向换算墙饰位置，v=0 对应墙根，v=1 对应天花板。
  function wallPoint(wall, u, v, inset) {
    var off = inset || 0;
    if (wall === 'north') return [-2.1 + u * 4.2, v * 2.8, -1.9 + off];
    if (wall === 'south') return [2.1 - u * 4.2, v * 2.8, 1.9 - off];
    if (wall === 'east') return [2.1 - off, v * 2.8, -1.9 + u * 3.8];
    return [-2.1 + off, v * 2.8, 1.9 - u * 3.8];
  }
  function wallUV(wall, p) {
    return { u: wall === 'north' ? (p[0] + 2.1) / 4.2 : wall === 'south' ? (2.1 - p[0]) / 4.2 : wall === 'east' ? (p[2] + 1.9) / 3.8 : (1.9 - p[2]) / 3.8, v: p[1] / 2.8 };
  }
  var VS = 'attribute vec3 aPosition;attribute vec2 aUV;attribute vec4 aColor;uniform mat4 uVP;uniform mat4 uMirrorVP;varying vec2 vUV;varying vec4 vColor;varying vec3 vWorld;varying vec4 vMirror;void main(){vUV=aUV;vColor=aColor;vWorld=aPosition;vMirror=uMirrorVP*vec4(aPosition,1.0);gl_Position=uVP*vec4(aPosition,1.0);}';
  // 百叶窗条纹用同一世界坐标投影到墙和地面；镜像采样只在白砖主通道启用。
  var FS = 'precision mediump float;uniform sampler2D uTexture;uniform sampler2D uReflection;uniform vec3 uTint;uniform vec3 uEye;uniform float uOpacity;uniform float uFloor;uniform float uGloss;uniform float uBlinds;uniform float uSun;uniform vec4 uLights[4];uniform vec3 uHorizon;uniform vec3 uZenith;uniform float uSky;uniform float uWeather;uniform float uFog;uniform float uSweep;uniform float uUnlit;uniform float uBase;uniform float uRain;uniform float uTime;varying vec2 vUV;varying vec4 vColor;varying vec3 vWorld;varying vec4 vMirror;void main(){if(uSky>0.5){vec3 dir=normalize(vWorld-uEye);vec3 sky=mix(uHorizon,uZenith,smoothstep(-0.55,0.45,dir.y));if(uWeather!=3.0){float disc=smoothstep(0.999,0.9995,dot(dir,normalize(vec3(-0.6,0.65,-0.8))));sky=mix(sky,vec3(1.0,0.91,0.72),disc*0.9);}if(uWeather==4.0&&dir.y>0.08){vec3 cell=floor(dir*190.0);float star=step(0.997,fract(sin(dot(cell,vec3(12.9898,78.233,35.81)))*43758.5453));sky+=vec3(0.45,0.42,0.32)*star;}gl_FragColor=vec4(sky,1.0);return;}vec4 tex=texture2D(uTexture,vUV)*vColor;if(tex.a<0.035)discard;vec3 light=uTint;for(int n=0;n<4;n++){float dist=distance(vWorld,uLights[n].xyz);light+=vec3(0.36,0.21,0.07)*uLights[n].w/(1.0+dist*dist*1.8);}float projected=vWorld.y-uBase+0.55*(2.1-vWorld.x);float slit=step(0.48,fract((projected-0.8)*6.0/1.65));float band=step(0.8,projected)*step(projected,2.45)*step(abs(vWorld.z+0.15+0.1*(2.1-vWorld.x)),0.9+0.6*(2.1-vWorld.x));float sun=band*uSun*mix(0.24,slit*0.42,uBlinds);light*=1.0-0.18*uBlinds*uSun*band*(1.0-slit);light+=vec3(0.25,0.15,0.05)*sun;vec3 color=tex.rgb*mix(light,vec3(1.0),uUnlit);if(uFloor>0.5&&uGloss>0.0&&vMirror.w>0.0){vec2 uv=vMirror.xy/vMirror.w*0.5+0.5;if(uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0){vec3 refl=texture2D(uReflection,uv).rgb;refl+=texture2D(uReflection,uv+vec2(0.0015,0.0)).rgb;refl+=texture2D(uReflection,uv-vec2(0.0015,0.0)).rgb;float fres=pow(1.0-abs(normalize(uEye-vWorld).y),2.0);color=mix(color,refl/3.0,(0.16+0.37*fres)*uGloss);}}float sweep=1.0-smoothstep(0.0,0.22,abs(vWorld.x+vWorld.z*0.45-uSweep));color+=vec3(0.15,0.12,0.07)*sweep;float rain=step(0.965,fract(vWorld.x*19.0+vWorld.z*13.0))*pow(max(0.0,sin(vWorld.y*5.0+uTime*3.0)),12.0)*uRain;color+=vec3(0.18,0.22,0.25)*rain;vec3 fog=mix(uHorizon,uZenith,smoothstep(-0.55,0.45,normalize(vWorld-uEye).y));color=mix(color,fog,uFog*smoothstep(7.0,24.0,length(vWorld.xz)));gl_FragColor=vec4(color,tex.a*uOpacity);}';
  // 建立有容量上限的顶点批次，复用 GPU 缓冲；每个顶点包含坐标、UV 和颜色。
  function Batch(gl) { this.data = new Float32Array(54000); this.count = 0; this.buffer = gl.createBuffer(); }
  Batch.prototype.vertex = function (p, uv, color) {
    if (this.count + 9 > this.data.length) throw new Error('房间几何超过预算');
    var n = this.count, a = this.data; a[n] = p[0]; a[n + 1] = p[1]; a[n + 2] = p[2]; a[n + 3] = uv[0]; a[n + 4] = uv[1];
    a[n + 5] = color[0]; a[n + 6] = color[1]; a[n + 7] = color[2]; a[n + 8] = color[3]; this.count += 9;
  };
  Batch.prototype.quad = function (points, uv, color) {
    var order = [0, 1, 2, 0, 2, 3], c = color || [1, 1, 1, 1];
    for (var i = 0; i < 6; i += 1) this.vertex(points[order[i]], uv[order[i]], c);
  };
  var FULL = [[0, 1], [1, 1], [1, 0], [0, 0]];
  function tileUV(tile) { var x = tile % 4 / 4, y = Math.floor(tile / 4) / 4, e = 3 / 1024, w = 250 / 1024; return [[x + e, y + e + w], [x + e + w, y + e + w], [x + e + w, y + e], [x + e, y + e]]; }
  // 创建一个六面房间渲染器；不可用时抛出错误，由主控换到独立的 2D 画布。
  function create(canvas, assets, onStatus) {
    var gl = canvas.getContext('webgl', { alpha: false, stencil: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('此设备未提供 WebGL');
    var program, loc = {}, textures = {}, textureKeys = {}, batches = {}, reflection, reflectionTexture, reflectionDepth;
    var state = null, selected = null, editing = false, activeWall = null, cameraMode = 'outside', previousMode = 'inside';
    var inside = { eye: SPOTS[0].p.slice(), yaw: .05, pitch: -.08 }, orbit = { yaw: -.48 }, camera, tween = null;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5), quality = 3, slow = 0, measured = 0, last = 0, lastActivity = -1000, raf = 0, disposed = false, lost = false, losses = 0;
    var dirty = true, sweepStart = -10000, wallAlpha = { north: 1, east: 1, south: 1, west: 1 }, stats = { drawCalls: 0, triangles: 0, textureBytes: 0, quality: 3, frames: 0, atlasBuilds: 0 };
    var currentFloor = 1, baseY = 0, outsideFar = false, exteriorScene = null;
    var aspect = 1, vp, mirrorVP, lostTimer = 0, interaction = null, effectTime = 0;
    var motionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)'), reducedMotion = !!(motionQuery && motionQuery.matches), wallMoving = false, rendering = false;
    function shader(type, source) {
      var sh = gl.createShader(type); gl.shaderSource(sh, source); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { var reason = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error('着色器编译失败：' + reason); } return sh;
    }
    // 重新建立上下文所属的纹理、缓冲和反射目标；上下文恢复不能复用旧 GPU 句柄。
    function init() {
      var vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
      program = gl.createProgram(); gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program); gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('房间着色器链接失败');
      ['aPosition', 'aUV', 'aColor'].forEach(function (key) { loc[key] = gl.getAttribLocation(program, key); });
      ['uVP', 'uMirrorVP', 'uTexture', 'uReflection', 'uTint', 'uEye', 'uOpacity', 'uFloor', 'uGloss', 'uBlinds', 'uSun', 'uLights[0]', 'uHorizon', 'uZenith', 'uSky', 'uWeather', 'uFog', 'uSweep', 'uUnlit', 'uBase', 'uRain', 'uTime'].forEach(function (key) { loc[key] = gl.getUniformLocation(program, key); });
      textures = {}; textureKeys = {}; batches = {}; stats.textureBytes = 0;
      ['north', 'east', 'south', 'west', 'floor', 'ceiling', 'atlas', 'shadow', 'spots', 'frame', 'sky', 'houses', 'curtain', 'windowmask', 'accents', 'exterior', 'exteriorGlow', 'glass', 'box', 'dome', 'rain', 'exteriorLight', 'ground'].forEach(function (key) { batches[key] = new Batch(gl); });
      upload('atlas', assets.atlas); var white = Tex.canvas(2); var w = white.getContext('2d'); w.fillStyle = '#fff'; w.fillRect(0, 0, 2, 2); upload('white', white);
      reflection = gl.createFramebuffer(); reflectionTexture = gl.createTexture(); reflectionDepth = gl.createRenderbuffer();
      gl.bindTexture(gl.TEXTURE_2D, reflectionTexture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); parameters();
      gl.bindRenderbuffer(gl.RENDERBUFFER, reflectionDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, 512, 512);
      gl.bindFramebuffer(gl.FRAMEBUFFER, reflection); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reflectionTexture, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, reflectionDepth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { quality = 1; onStatus('反射不可用，已切换柔光模式'); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); stats.textureBytes += 512 * 512 * 8;
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
      invalidate();
    }
    function parameters() { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    // 同一材质改变时更新原纹理，不累积旧贴图；显存统计包含 RGBA8 和反射深度缓冲。
    function upload(key, source) {
      if (!textures[key]) textures[key] = { handle: gl.createTexture(), bytes: 0 };
      var t = textures[key]; stats.textureBytes -= t.bytes; t.bytes = source.width * source.height * 4; stats.textureBytes += t.bytes;
      gl.bindTexture(gl.TEXTURE_2D, t.handle); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); parameters();
    }
    function refreshTextures() {
      var r = Model.room(state, currentFloor);
      if(textureKeys.atlas!==currentFloor){var sheet=assets.themeAtlas(currentFloor);upload('atlas',sheet);atlasAlpha=sheet.getContext('2d').getImageData(0,0,1024,1024).data;textureKeys.atlas=currentFloor;}
      var exKey=JSON.stringify([state.house.exterior,state.house.name,state.mood]);if(textureKeys.exterior!==exKey){upload('exterior',Tex.exterior(state,assets));textureKeys.exterior=exKey;stats.atlasBuilds+=1;}
      Model.WALLS.forEach(function (name) { var key = JSON.stringify([r.walls[name],r.renovated]); if (textureKeys[name] !== key) { upload(name, Tex.wall(name, r.walls[name], !r.renovated)); textureKeys[name] = key; } });
      var finish=r.renovated?r.finishes.flooring:-1;if(textureKeys.floor!==finish){upload('floor',Tex.floor(finish));textureKeys.floor=finish;}
      if (textureKeys.sky !== state.mood+currentFloor) { upload('sky', Tex.outdoors(state.mood, false, currentFloor===3)); upload('houses', Tex.outdoors(state.mood, true)); textureKeys.sky = state.mood+currentFloor; }
    }
    // 墙面辅助态正对墙中心并按墙宽调节视角，窄屏也能完整编辑；焦距与机位一同插值。
    function desiredCamera() {
      if(cameraMode==='outside'){
        var h=3, distance=(outsideFar?19:10)+h*.6;
        distance=Math.max(distance,(outsideFar?11:5.3)/Math.max(.5,aspect));
        return {eye:[Math.sin(orbit.yaw)*distance,h*.65+distance*.35,Math.cos(orbit.yaw)*distance],target:[outsideFar?-1:0,h*.42,0],ortho:0};
      }
      if (cameraMode === 'wall') {
        var center = world(wallPoint(activeWall, .5, .5, 0)), eye = world(wallPoint(activeWall, .5, .5, 3));
        var height = canvas.getBoundingClientRect().height;
        var fit = Math.max(activeWall === 'north' || activeWall === 'south' ? 4.65 : 4.25, 3.1 * aspect * height / Math.max(70, height - 90));
        return { eye: eye, target: center, ortho: 0, lens: 6 * aspect / fit };
      }
      if (cameraMode === 'orbit') return { eye: [Math.sin(orbit.yaw) * 6.4, 5.05 + baseY, Math.cos(orbit.yaw) * 6.4], target: [0, .8 + baseY, 0], ortho: 0 };
      return { eye: world(inside.eye), target: [inside.eye[0] + Math.sin(inside.yaw) * Math.cos(inside.pitch), baseY + inside.eye[1] + Math.sin(inside.pitch), inside.eye[2] - Math.cos(inside.yaw) * Math.cos(inside.pitch)], ortho: 0, wide: true };
    }
    // 过渡从当前实际画面继续，不排队播放过时的切换；期间同步淡去遮挡镜头的墙和屋顶。
    function transition(duration) { tween = { from: camera || desiredCamera(), start: performance.now(), duration: duration }; invalidate(); }
    function updateCamera(now) {
      var next = desiredCamera();
      next.lens = next.lens || projection(aspect, 0, next.wide)[5];
      if (tween) {
        var t = Model.clamp((now - tween.start) / tween.duration, 0, 1), f = t * t * (3 - 2 * t);
        camera = { eye: next.eye.map(function (n, i) { return tween.from.eye[i] + (n - tween.from.eye[i]) * f; }), target: next.target.map(function (n, i) { return tween.from.target[i] + (n - tween.from.target[i]) * f; }), ortho: t < 1 ? 0 : next.ortho, wide: next.wide, lens: (tween.from.lens || projection(aspect, 0, tween.from.wide)[5]) * (1 - f) + next.lens * f };
        if (t === 1) tween = null;
      } else camera = next;
      var proj = projection(aspect, camera.ortho, camera.wide);
      if (camera.lens) { proj[0] = camera.lens / aspect; proj[5] = camera.lens; }
      vp = mul(proj, view(camera.eye, camera.target));
      var reflected = mirror(camera); reflected.eye[1]+=2*baseY;reflected.target[1]+=2*baseY; mirrorVP = mul(proj, view(reflected.eye, reflected.target, [0, -1, 0]));
      wallMoving = false;
      Model.WALLS.forEach(function (name) {
        var hidden = cameraMode === 'orbit' && (name === 'north' && camera.eye[2] < -1.9 || name === 'south' && camera.eye[2] > 1.9 || name === 'east' && camera.eye[0] > 2.1 || name === 'west' && camera.eye[0] < -2.1);
        var target = hidden ? 0 : 1;
        if (cameraMode === 'wall') target = name === activeWall ? 1 : 0;
        wallAlpha[name] += (target - wallAlpha[name]) * .25;
        if (Math.abs(target - wallAlpha[name]) < .005) wallAlpha[name] = target;
        else wallMoving = true;
      });
    }
    // 聚焦房间的几何与家具都使用一楼局部坐标，切换房间不改变编辑高度。
    function world(p){return [p[0],p[1]+baseY,p[2]];}
    function quad(key, points, tile, color) { batches[key].quad(points.map(world), tile === undefined ? FULL : tileUV(tile), color); }
    // 墙面分段沿用整面墙的 UV，因此开窗不会使墙纸和护墙板出现拼接错位。
    function wallQuad(name, u0, v0, u1, v1) {
      var p = [wallPoint(name, u0, v0), wallPoint(name, u1, v0), wallPoint(name, u1, v1), wallPoint(name, u0, v1)];
      batches[name].quad(p.map(world), [[u0, 1 - v0], [u1, 1 - v0], [u1, 1 - v1], [u0, 1 - v1]]);
    }
    function eastRect(z0, y0, z1, y1, color) { quad('frame', [[2.085, y0, z0], [2.085, y0, z1], [2.085, y1, z1], [2.085, y1, z0]], undefined, color); }
    // 家具局部平面按世界 Y 轴旋转，顶面与前后侧片共用同一摆放中心。
    function part(item, points, tile, color, uv) {
      var a = item.rot * PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      var transformed=points.map(function(p){return world([item.x+p[0]*ca-p[2]*sa,item.y+p[1],item.z+p[0]*sa+p[2]*ca]);});
      batches.atlas.quad(transformed,uv||tileUV(tile),color);
    }
    function horizontal(key, x, y, z, w, d, tile, color) { quad(key, [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]], tile, color); }
    // 地面踩点必须位于舞台底部控制区之上；被胶囊遮住的点不绘制也不参与拾取。
    function spotVisible(spot){var p=project([spot.p[0],.028,spot.p[2]]),r=canvas.getBoundingClientRect();return !!(p&&p.y<r.bottom-90&&p.y>r.top+70);}
    // 选中轮廓随家具旋转，杯子的轮廓位于桌面高度，不投射到地板。
    function footprint(item, meta) {
      var w = meta.w / 2 + .018, d = meta.d / 2 + .018, h = item.y + .022, a = item.rot * PI / 180;
      function stripe(x0,z0,x1,z1) {
        quad('accents', [[x0,h,z0],[x1,h,z0],[x1,h,z1],[x0,h,z1]].map(function (p) { return [item.x+p[0]*Math.cos(a)-p[2]*Math.sin(a),p[1],item.z+p[0]*Math.sin(a)+p[2]*Math.cos(a)]; }), undefined, [1,.83,.58,.95]);
      }
      stripe(-w,-d,w,-d+.009); stripe(-w,d-.009,w,d); stripe(-w,-d,-w+.009,d); stripe(w-.009,-d,w,d);
    }
    // 爱心采用小型扇形网格，最多三个；主画面绘制此批次，镜面通道不包含它。
    function hearts(item, meta, t) {
      var right = norm([camera.eye[2]-item.z,0,item.x-camera.eye[0]]), count = interaction.quiet ? 1 : 3;
      for (var n = 0; n < count; n += 1) {
        var offset = (n-(count-1)/2)*.15, y = item.y+meta.h+.08+(interaction.quiet ? 0 : t*.22)+n*.04;
        var center = [item.x+right[0]*offset,y,item.z+right[2]*offset], color = [1,.48,.55,1-t];
        function point(angle) { var x = 16*Math.pow(Math.sin(angle),3)*.0035, dy=(13*Math.cos(angle)-5*Math.cos(2*angle)-2*Math.cos(3*angle)-Math.cos(4*angle))*.0035; return [center[0]+right[0]*x,center[1]+dy,center[2]+right[2]*x]; }
        for (var step = 0; step < 24; step += 1) { batches.accents.vertex(world(center),[0,0],color); batches.accents.vertex(world(point(step*2*PI/24)),[0,0],color); batches.accents.vertex(world(point((step+1)*2*PI/24)),[0,0],color); }
      }
    }
    // 同一时间只保留一次戳猫反馈，连续轻点覆盖开始时刻，不累积动画或计时器。
    function playInteraction(uid, kind) {
      var item = state && Model.room(state, currentFloor).floorItems.find(function (i) { return i.uid === uid; });
      if (editing || cameraMode === 'wall' || kind !== 'pet' || !item || item.id !== 'orange_cat') return;
      interaction = { uid: uid, start: performance.now(), duration: reducedMotion || quality < 2 ? 350 : 600, quiet: reducedMotion || quality < 2 }; invalidate();
    }
    function clearInteractions() { interaction = null; invalidate(); }
    // 柜体和推车的水平面、侧面共享木纹，正面贴精绘部件，侧视仍有实际厚度。
    function furnitureBox(item,x,y,z,w,h,d,front){
      var l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2,t=y+h;
      part(item,[[l,y,f],[r,y,f],[r,t,f],[l,t,f]],front===undefined?3:front);
      part(item,[[r,y,b],[l,y,b],[l,t,b],[r,t,b]],3);
      part(item,[[l,y,b],[l,y,f],[l,t,f],[l,t,b]],3,[.8,.8,.8,1]);part(item,[[r,y,f],[r,y,b],[r,t,b],[r,t,f]],3);
      part(item,[[l,t,f],[r,t,f],[r,t,b],[l,t,b]],3);part(item,[[l,y,b],[r,y,b],[r,y,f],[l,y,f]],3);
    }
    // 将当前层已点亮的灯具换算为世界位置；最多四盏按摆放顺序参与局部光照，关闭的灯不占名额。
    function activeLights() {
      return Model.allItems(state,currentFloor).filter(function(i){return Model.ITEMS[i.id].light&&i.lit;}).slice(0,4).map(function(i){
        var m=Model.ITEMS[i.id], p=m.type==='wall'?wallPoint(i.wall,i.u,i.v,.08):[i.x,i.y+m.h*.8,i.z];
        return {uid:i.uid,position:world(p)};
      });
    }
    // 只有看得见的雨夜场景持续播放；低档、墙面编辑和减少动态偏好不请求雨丝动画帧。
    function rainVisible(){return !!(state&&state.mood==='rain'&&quality>1&&!reducedMotion&&cameraMode!=='wall'&&(cameraMode==='outside'||cameraMode==='orbit'||currentFloor===3));}
    // 天空围绕相机取方向着色，六个面的接缝共享同一方向颜色，不受楼层坐标影响。
    function atmosphere(){
      var c=camera.eye,r=16;
      [[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]],[[1,-1,1],[-1,-1,1],[-1,1,1],[1,1,1]],[[-1,-1,1],[-1,-1,-1],[-1,1,-1],[-1,1,1]],[[1,-1,-1],[1,-1,1],[1,1,1],[1,1,-1]],[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,1],[1,-1,1],[1,-1,-1],[-1,-1,-1]]].forEach(function(face){batches.dome.quad(face.map(function(p){return p.map(function(v,i){return c[i]+v*r;});}),FULL);});
      if(rainVisible()&&(cameraMode==='outside'||cameraMode==='orbit'))for(var n=0;n<90;n+=1){
        var x=(n*1.73)%18-9,z=(n*2.37)%14-7,span=1*3+3,y=span-((effectTime*.003+n*.79)%span);
        batches.rain.quad([[x,y,z],[x+.012,y,z],[x+.12,y+.36,z],[x+.108,y+.36,z]],FULL,[.76,.85,.92,.28]);
      }
    }
    // 建筑面可携带连续窗格 UV 或光晕顶点颜色，普通墙面仍使用完整图块。
    function exteriorFace(f,batch){
      var uv=f.uv?f.uv.map(function(p){var origin=tileUV(f.tile)[3];return [origin[0]+p[0]*250/1024,origin[1]+p[1]*250/1024];}):f.tile===null?FULL:tileUV(f.tile);
      if(f.colors)[0,1,2,0,2,3].forEach(function(i){batch.vertex(f.points[i],uv[i],f.colors[i]);});
      else batch.quad(f.points,uv,f.color);
    }
    // 将当前建筑、室内纸雕和天气效果组装到各材质批次，供主画面与反射通道共用。
    function geometry() {
      Object.keys(batches).forEach(function (key) { batches[key].count = 0; });
      atmosphere();
      exteriorScene=app.HD2DExterior.build(state,{floor:currentFloor,mode:cameraMode,wallAlpha:wallAlpha,selected:selected});
      exteriorScene.opaque.forEach(function(f){exteriorFace(f,f.tile===null?batches.ground:batches.exterior);});
      exteriorScene.glow.forEach(function(f){exteriorFace(f,f.tile===null?batches.exteriorLight:batches.exteriorGlow);});
      // 透明玻璃从远到近绘制，深度测试保留、深度写入关闭，绕到背面也不会盖掉前框。
      exteriorScene.glass.sort(function(a,b){function distance(f){var p=f.points[0];return Math.pow(p[0]-camera.eye[0],2)+Math.pow(p[1]-camera.eye[1],2)+Math.pow(p[2]-camera.eye[2],2);}return distance(b)-distance(a);}).forEach(function(f){batches.glass.quad(f.points,tileUV(f.tile),f.color);});
      if(cameraMode==='outside'){uploadBatches();return;}
      var room = Model.room(state, currentFloor), blinds = room.finishes.window === 2, rectangular = room.finishes.window !== 0;
      ['north', 'south', 'west'].forEach(function (w) { wallQuad(w, 0, 0, 1, 1); });
      var u0 = (.85) / 3.8, u1 = 2.65 / 3.8, top = 2.55 / 2.8, bottom = .8 / 2.8;
      wallQuad('east', 0, 0, u0, 1); wallQuad('east', u1, 0, 1, 1); wallQuad('east', u0, 0, u1, bottom); wallQuad('east', u0, top, u1, 1);
      var wood = [.64, .46, .31, 1];
      quad('windowmask', [[2.09, .8, -1.05], [2.09, .8, .75], [2.09, rectangular ? 2.5 : 1.65, .75], [2.09, rectangular ? 2.5 : 1.65, -1.05]]);
      eastRect(-1.1, .75, -1.045, 2.55, wood); eastRect(.745, .75, .80, 2.55, wood); eastRect(-1.1, .75, .80, .81, wood);
      if (!rectangular) {
        for (var i = 0; i < 16; i += 1) {
          var z0 = -1.05 + i * 1.8 / 16, z1 = z0 + 1.8 / 16;
          var y0 = 1.65 + Math.sqrt(Math.max(0, .81 - Math.pow(z0 + .15, 2))), y1 = 1.65 + Math.sqrt(Math.max(0, .81 - Math.pow(z1 + .15, 2)));
          var uv0 = (z0 + 1.9) / 3.8, uv1 = (z1 + 1.9) / 3.8;
          quad('windowmask', [[2.09, 1.65, z0], [2.09, 1.65, z1], [2.09, y1, z1], [2.09, y0, z0]]);
          batches.east.quad([[2.1, y0, z0], [2.1, y1, z1], [2.1, 2.55, z1], [2.1, 2.55, z0]].map(world), [[uv0, 1 - y0 / 2.8], [uv1, 1 - y1 / 2.8], [uv1, 1 - top], [uv0, 1 - top]]);
          quad('frame', [[2.08, y0 - .035, z0], [2.08, y1 - .035, z1], [2.08, y1 + .025, z1], [2.08, y0 + .025, z0]], undefined, wood);
        }
        eastRect(-.175, .8, -.125, 2.55, wood); eastRect(-1.05, 1.45, .75, 1.49, wood);
      } else {
        eastRect(-1.1, 2.49, .8, 2.56, wood);
        if(!blinds){eastRect(-.175,.8,-.125,2.5,wood);eastRect(-1.05,1.65,.75,1.7,wood);}
        for (var slat = 0; blinds && slat < 6; slat += 1) eastRect(-1.05, .95 + slat * .25, .75, 1.01 + slat * .25, [.73, .58, .41, 1]);
      }
      horizontal('floor', 0, 0, 0, 4.2, 3.8);
      horizontal('ceiling', 0, 2.8, 0, 4.2, 3.8, undefined, [.95, .90, .80, 1]);
      quad('sky', [[6, -.9, -6], [6, -.9, 5], [6, 5, 5], [6, 5, -6]]);
      quad('houses', [[4.5, -.4, -5], [4.5, -.4, 4], [4.5, 3, 4], [4.5, 3, -5]]);
      // 白纱帘为轻透明竖片，缝边使用不同透明度，保留窗外视差。
      for (var curtain = 0; room.finishes.curtain && curtain < 2; curtain += 1) for (var fold = 0; fold < 5; fold += 1) {
        var z = (curtain ? .64 : -1.15) + fold * .055;
        quad('curtain', [[2.0, .35, z], [1.98, .35, z + .055], [2.0, 2.52, z + .055], [2.0, 2.52, z]], undefined, [1, .97, .88, fold % 2 ? .35 : .55]);
      }
      if (cameraMode !== 'wall') room.floorItems.forEach(function (item) {
        var m = Model.ITEMS[item.id], w = m.w / 2, d = m.d / 2;
        if (m.type !== 'rug') horizontal('shadow', item.x, .006, item.z, m.w * 1.3, m.d * 1.3, 11);
        var color = [1, 1, 1, 1];
        if (m.type === 'bed') {
          // 床垫横向覆盖床裙，床头床尾嵌入两厘米；接合面错开以免共面闪烁。
          part(item, [[-w, .42, d], [w, .42, d], [w, .42, -d], [-w, .42, -d]], 0, color);
          w -= .015; d -= .02;
          part(item, [[-w, .08, -d], [w, .08, -d], [w, 1.25, -d], [-w, 1.25, -d]], 1, color);
          part(item, [[w, .08, d], [-w, .08, d], [-w, .6, d], [w, .6, d]], 2, color);
          part(item, [[-w, .07, d], [-w, .07, -d], [-w, .42, -d], [-w, .42, d]], 15, color);
          part(item, [[w, .07, -d], [w, .07, d], [w, .42, d], [w, .42, -d]], 15, color);
        } else if (m.type === 'desk') {
          // 桌板厚 3.5 厘米，桌身缩进到 95% 并插入板内 1.5 厘米，四个方向都保持咬合。
          part(item, [[-w, .78, d], [w, .78, d], [w, .78, -d], [-w, .78, -d]], 3, color);
          part(item, [[-w, .745, -d], [w, .745, -d], [w, .745, d], [-w, .745, d]], 3, [.72, .65, .55, 1]);
          [[[-w,d],[w,d]],[[w,-d],[-w,-d]],[[-w,-d],[-w,d]],[[w,d],[w,-d]]].forEach(function (edge) {
            part(item, [[edge[0][0],.745,edge[0][1]],[edge[1][0],.745,edge[1][1]],[edge[1][0],.78,edge[1][1]],[edge[0][0],.78,edge[0][1]]], 3, [.87,.8,.69,1]);
          });
          w *= .95; d *= .95;
          part(item, [[-w, 0, d], [w, 0, d], [w, .76, d], [-w, .76, d]], 4, color);
          part(item, [[w, 0, -d], [-w, 0, -d], [-w, .76, -d], [w, .76, -d]], 4, [.85, .8, .75, 1]);
          part(item, [[-w, 0, -d], [-w, 0, d], [-w, .76, d], [-w, .76, -d]], 5, color);
          part(item, [[w, 0, d], [w, 0, -d], [w, .76, -d], [w, .76, d]], 5, color);
        } else if(m.type==='counter'){
          furnitureBox(item,0,0,0,m.w,m.h,m.d,0);
        } else if(m.type==='cart'){
          // 两层木托板承托花箱，完整花箱立面占 45 厘米高度；顶部仍为 .85 米，承接花瓶。
          furnitureBox(item,0,.27,0,m.w,.07,m.d,3);furnitureBox(item,0,.78,0,m.w,.07,m.d,3);
          [-.44,.44].forEach(function(x){[-.2,.2].forEach(function(z){furnitureBox(item,x,.08,z,.055,.75,.055,3);});});
          part(item,[[-w,.34,d+.005],[w,.34,d+.005],[w,.79,d+.005],[-w,.79,d+.005]],0);
          [-.4,.4].forEach(function(x){furnitureBox(item,x,0,.2,.18,.2,.08,3);});
        } else if(m.type==='table'){
          // 十二边圆桌顶面的 UV 由同一平面坐标计算，相邻扇片共享边缘纹理；三厘米厚边承接桌面。
          for(var seg=0;seg<12;seg+=1){var a=seg*PI/6,b=(seg+1)*PI/6,p0=[Math.cos(a)*w,.76,Math.sin(a)*w],p1=[Math.cos(b)*w,.76,Math.sin(b)*w];var topPoints=[[0,.76,0],p0,p1,[0,.76,0]], origin=tileUV(3)[3];var topUV=topPoints.map(function(p){return [origin[0]+(p[0]/(w*2)+.5)*250/1024,origin[1]+(p[2]/(w*2)+.5)*250/1024];});part(item,topPoints,3,undefined,topUV);part(item,[[p0[0],.73,p0[2]],[p1[0],.73,p1[2]],p1,p0],3);}
          furnitureBox(item,0,.05,0,.12,.69,.12,3);furnitureBox(item,0,.01,0,.55,.06,.12,3);furnitureBox(item,0,.01,0,.12,.06,.55,3);
        } else if (m.type === 'rug') part(item, [[-w, .012, d], [w, .012, d], [w, .012, -d], [-w, .012, -d]], 10, color);
        else {
          // 跳跃只偏移本帧副本，反射和主画面共用位置，存档坐标保持原值。
          if (interaction && interaction.uid === item.uid) {
            var t = Math.min(1, (effectTime - interaction.start) / interaction.duration);
            item = Object.assign({}, item, { y: item.y + (interaction.quiet ? 0 : Math.sin(t * PI) * .11) });
            hearts(item, m, t);
          }
          var right = norm([camera.eye[2] - item.z, 0, item.x - camera.eye[0]]);
          quad('atlas', [[item.x - right[0] * w, item.y, item.z - right[2] * w], [item.x + right[0] * w, item.y, item.z + right[2] * w], [item.x + right[0] * w, item.y + m.h, item.z + right[2] * w], [item.x - right[0] * w, item.y + m.h, item.z - right[2] * w]], m.tile, color);
        }
        if (selected === item.uid) footprint(item, m);
      });
      room.wallItems.forEach(function (item) {
        if (wallAlpha[item.wall] < .05) return;
        var m = Model.ITEMS[item.id], wallW = item.wall === 'north' || item.wall === 'south' ? 4.2 : 3.8;
        var u = m.w / wallW / 2, v = m.h / 2.8 / 2;
        quad('atlas', [wallPoint(item.wall, item.u - u, item.v - v, .02), wallPoint(item.wall, item.u + u, item.v - v, .02), wallPoint(item.wall, item.u + u, item.v + v, .02), wallPoint(item.wall, item.u - u, item.v + v, .02)], m.tile, [m.light&&!item.lit?.45:1,m.light&&!item.lit?.45:1,m.light&&!item.lit?.45:1,wallAlpha[item.wall]]);
        if (selected === item.uid) {
          // 四角短线位于挂画前方一厘米，只标记画框边界，不改变油画本身颜色。
          [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sy) {
            var cu = item.u + sx * u, cv = item.v + sy * v;
            quad('accents', [wallPoint(item.wall, cu, cv, .03), wallPoint(item.wall, cu - sx * .035, cv, .03), wallPoint(item.wall, cu - sx * .035, cv + .004, .03), wallPoint(item.wall, cu, cv + .004, .03)], undefined, [1,.81,.57,1]);
            quad('accents', [wallPoint(item.wall, cu, cv, .03), wallPoint(item.wall, cu + .003, cv, .03), wallPoint(item.wall, cu + .003, cv - sy * .045, .03), wallPoint(item.wall, cu, cv - sy * .045, .03)], undefined, [1,.81,.57,1]);
          }); });
        }
      });
      if (room.renovated && cameraMode === 'inside' && !editing) SPOTS.forEach(function (spot) { if(spotVisible(spot))horizontal('spots', spot.p[0], .028, spot.p[2], .24, .24, 13); });
      // 吊灯包含灯罩和吊绳，保持接近正方形的精绘比例，顶端位于天花板下方。
      if (room.renovated && cameraMode === 'inside') {
        quad('atlas', [[-.28, 2.15, -.1], [.28, 2.15, -.1], [.28, 2.72, -.1], [-.28, 2.72, -.1]], 14, room.ceilingLit ? [1, 1, 1, 1] : [.65, .65, .65, 1]);
      }
      if(!room.renovated){
        var boxFaces=[[[ -.5,0,.6],[.5,0,.6],[.5,.7,.6],[-.5,.7,.6]],[[-.5,.7,.6],[.5,.7,.6],[.5,.7,-.2],[-.5,.7,-.2]],[[-.5,0,-.2],[-.5,0,.6],[-.5,.7,.6],[-.5,.7,-.2]],[[.5,0,.6],[.5,0,-.2],[.5,.7,-.2],[.5,.7,.6]]];
        boxFaces.forEach(function(p){quad('box',p,10);});
      }
      if(currentFloor===3){
        ['north','south','east','west','ceiling','frame','curtain','houses'].forEach(function(k){batches[k].count=0;});
        // 花房的七十厘米矮墙读取本层墙裙，上部继续透过玻璃看天空。
        Model.WALLS.forEach(function(name){wallQuad(name,0,0,1,.25);});
        batches.sky.count=0;
      }
      uploadBatches();
    }
    // 每帧只上传已组装的有效顶点区间，所有楼层共用固定批次数量。
    function uploadBatches(){
      Object.keys(batches).forEach(function (key) { var batch = batches[key]; gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer); gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.count), gl.DYNAMIC_DRAW); });
    }
    function drawBatch(key, texture, opacity, floor, unlit) {
      var b = batches[key]; if (!b.count || opacity < .005) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buffer); gl.enableVertexAttribArray(loc.aPosition); gl.enableVertexAttribArray(loc.aUV); gl.enableVertexAttribArray(loc.aColor);
      gl.vertexAttribPointer(loc.aPosition, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(loc.aColor, 4, gl.FLOAT, false, 36, 20);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[texture].handle); gl.uniform1f(loc.uOpacity, opacity); gl.uniform1f(loc.uFloor, floor ? 1 : 0); gl.uniform1f(loc.uUnlit, unlit ? 1 : 0);
      // 窗内投光只作用于当前室内，街区壳体使用自身面片明暗，不接收室内窗洞光带。
      gl.uniform1f(loc.uSun,key.indexOf('exterior')===0||key==='ground'||key==='glass'||state.mood==='night'||state.mood==='rain'?0:1);
      gl.uniform1f(loc.uRain,key==='glass'&&rainVisible()?1:0);
      gl.uniform1f(loc.uSky,key==='dome'?1:0);gl.uniform1f(loc.uFog,key==='exterior'||key==='ground'?1:0);
      gl.drawArrays(gl.TRIANGLES, 0, b.count / 9); stats.drawCalls += 1; stats.triangles += b.count / 27;
    }
    // 反射通道排除地板和交互标记，避免递归反射；所有物体都位于地板上方。
    function pass(reflect) {
      gl.uniformMatrix4fv(loc.uVP, false, reflect ? mirrorVP : vp);
      gl.depthMask(false);drawBatch('dome','white',1,false,true);gl.depthMask(true);
      if(cameraMode==='outside'){
        drawBatch('ground','white',1,false,false);drawBatch('exterior','exterior',1,false,false);drawBatch('exteriorGlow','exterior',1,false,true);gl.depthMask(false);drawBatch('exteriorLight','white',1,false,true);drawBatch('rain','white',1,false,true);drawBatch('glass','exterior',1,false,false);gl.depthMask(true);return;
      }
      if(!reflect&&cameraMode!=='wall'){drawBatch('ground','white',1,false,false);drawBatch('exterior','exterior',1,false,false);drawBatch('exteriorGlow','exterior',1,false,true);gl.depthMask(false);drawBatch('exteriorLight','white',1,false,true);gl.depthMask(true);}
      // 模板缓冲限定窗景只出现在真实开口内，模型环绕时不会露出远景平面的外轮廓。
      gl.enable(gl.STENCIL_TEST); gl.stencilMask(255); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false); gl.depthMask(false); drawBatch('windowmask', 'white', wallAlpha.east, false, true);
      gl.colorMask(true, true, true, true); gl.depthMask(true); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      if(currentFloor!==3) drawBatch('sky', 'sky', wallAlpha.east, false, true); drawBatch('houses', 'houses', wallAlpha.east, false, true); gl.disable(gl.STENCIL_TEST);
      Model.WALLS.forEach(function (name) { if(wallAlpha[name]>.995)drawBatch(name, name, 1, false, false); });
      if (cameraMode === 'inside' && !tween) drawBatch('ceiling', 'white', 1, false, false);
      drawBatch('frame', 'white', wallAlpha.east, false, false);
      if (!reflect && cameraMode !== 'wall') drawBatch('floor', 'floor', 1, true, false);
      gl.depthMask(false); if (!reflect && cameraMode !== 'wall') drawBatch('shadow', 'atlas', 1, false, false); gl.depthMask(true);
      drawBatch('atlas', 'atlas', 1, false, false);drawBatch('box','exterior',1,false,false);
      gl.depthMask(false);
      // 淡出的墙最后混合且不写深度，让家具在整个过渡中都能透出。
      Model.WALLS.forEach(function(name){if(wallAlpha[name]<=.995)drawBatch(name,name,wallAlpha[name],false,false);});
      drawBatch('curtain', 'white', wallAlpha.east, false, false);
      if (!reflect) { if(cameraMode!=='wall')drawBatch('glass','exterior',1,false,false); drawBatch('spots', 'atlas', 1, false, true); drawBatch('accents', 'white', 1, false, true);drawBatch('rain','white',1,false,true); } gl.depthMask(true);
    }
    function render(now) {
      if (!state || lost || disposed) return;
      effectTime = now; if (interaction && now - interaction.start >= interaction.duration) interaction=null;
      updateCamera(now); geometry();
      var r = Model.room(state, currentFloor), night = state.mood === 'night' || state.mood === 'rain';
      var tint = night ? (cameraMode==='outside'||r.ceilingLit ? [.66, .61, .58] : [.32, .39, .49]) : state.mood === 'sunset' ? [1.02, .97, .91] : [1.02, 1.0, .94];
      var lamps=activeLights(),packed=new Float32Array(16);lamps.forEach(function(l,i){packed.set(l.position.concat([1]),i*4);});
      var palette=Tex.skyPalette(state.mood);function rgb(hex){return [1,3,5].map(function(i){return parseInt(hex.slice(i,i+2),16)/255;});}
      stats.drawCalls = stats.triangles = 0;
      gl.useProgram(program); gl.uniform1f(loc.uBase,baseY);gl.uniform1f(loc.uTime,now/1000); gl.uniform1i(loc.uTexture, 0); gl.uniform1i(loc.uReflection, 1); gl.uniform3fv(loc.uTint, tint); gl.uniform3fv(loc.uEye, camera.eye);
      gl.uniformMatrix4fv(loc.uMirrorVP, false, mirrorVP); gl.uniform1f(loc.uBlinds, r.finishes.window === 2 ? 1 : 0); gl.uniform1f(loc.uSun, night ? 0 : 1);
      gl.uniform4fv(loc['uLights[0]'],packed);gl.uniform3fv(loc.uHorizon,rgb(palette[0]));gl.uniform3fv(loc.uZenith,rgb(palette[1]));gl.uniform1f(loc.uWeather,['afternoon','sunset','rain','night'].indexOf(state.mood)+1);
      gl.uniform1f(loc.uSweep, now - sweepStart < 450 ? -4 + (now - sweepStart) / 450 * 8 : -100);
      var gloss = r.finishes.flooring === 1 && quality > 2 && cameraMode !== 'wall' && cameraMode !== 'outside' && r.renovated;
      // 反射目标正在写入时解绑其采样纹理，避免 WebGL 的 framebuffer feedback 错误。
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures.white.handle); gl.uniform1f(loc.uGloss, 0);
      if (gloss) { gl.bindFramebuffer(gl.FRAMEBUFFER, reflection); gl.viewport(0, 0, 512, 512); gl.clearColor(.79, .73, .65, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); pass(true); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(night?.17:.88,night?.21:.84,night?.29:.77,1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, reflectionTexture); gl.uniform1f(loc.uGloss, gloss ? 1 : 0); pass(false);
      stats.frames += 1; stats.quality = quality;
    }
    // 连续活动帧每满九十帧评估降档；闲置、后台恢复后的首帧不计入慢帧样本。
    function tick(now) {
      raf=0;if(disposed||document.hidden||lost)return;
      if(last&&now-last<500){measured+=1;if(now-last>45)slow+=1;}last=now;
      if(measured>=90){
        if(slow>55&&quality>0){quality-=1;interaction=null;if(quality===0)dpr=1;resize();onStatus(quality===2?'已关闭倒影以保持流畅':quality===1?'已暂停玻璃雨痕动态效果':'已降低分辨率以保持流畅');}
        else if(slow>75&&quality===0){onStatus('fallback');return;}
        measured=slow=0;
      }
      rendering=true;dirty=false;render(now);rendering=false;lastActivity=performance.now();
      if(!disposed&&!lost&&!document.hidden&&(dirty||tween||wallMoving||interaction||now-sweepStart<450||rainVisible())){if(!raf)raf=requestAnimationFrame(tick);}
    }
    // 每个渲染器最多保留一个待执行帧；静止后由交互、状态或可见性变化唤醒。
    function start(){if(!raf&&!rendering&&!lost&&!disposed&&!document.hidden){
      // 连续拖动可能逐次唤醒单帧；只有输入间隔超过 250ms 才开始新样本，避免漏掉拖动中的慢帧。
      if(performance.now()-lastActivity>250){last=0;measured=slow=0;}raf=requestAnimationFrame(tick);
    }}
    function invalidate(){dirty=true;start();}
    function motionChanged(event){reducedMotion=event.matches;interaction=null;invalidate();}
    function resize() {
      var rect = canvas.getBoundingClientRect(), pixels = quality ? 2000000 : 1000000;
      var scale = Math.min(dpr, Math.sqrt(pixels / Math.max(1, rect.width * rect.height)));
      canvas.width = Math.max(1, Math.floor(rect.width * scale)); canvas.height = Math.max(1, Math.floor(rect.height * scale)); aspect = canvas.width / canvas.height; invalidate();
    }
    function setScene(next, options) { var previous=currentFloor;state = next;currentFloor=options.floor||1;baseY=0;outsideFar=!!options.far;if(previous!==currentFloor){clearInteractions();transition(380);} selected = options.selected; editing = options.editing; if (editing) clearInteractions(); if (!lost) refreshTextures(); invalidate(); }
    function setCamera(mode, wall) {
      clearInteractions();
      if (mode === 'wall') { if (cameraMode !== 'wall') previousMode = cameraMode; activeWall = wall; }
      cameraMode = mode; transition(mode === 'wall' ? 320 : 380);
    }
    function exitWall() { setCamera(previousMode); }
    function dragCamera(dx, dy) {
      clearInteractions();
      if (cameraMode === 'wall') return;
      tween = null;
      if (cameraMode === 'orbit' || cameraMode === 'outside') orbit.yaw -= dx * .008;
      else { inside.yaw -= dx * .006; inside.pitch = Model.clamp(inside.pitch + dy * .005, -55 * PI / 180, 55 * PI / 180); }
      invalidate();
    }
    function walk(index) { clearInteractions(); if (cameraMode !== 'inside') return; inside.eye = SPOTS[index].p.slice(); transition(560); }
    function screenRay(x, y) { var rect = canvas.getBoundingClientRect(); var result=ray(camera || desiredCamera(), (x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2, aspect);if(cameraMode!=='outside')result.origin[1]-=baseY;return result; }
    // 拾取仅检查当前可见墙和家具；透明立绘使用包内图集 Alpha 排除外框空白。
    function pick(x, y) {
      if (!state) return null;
      var r = screenRay(x, y);if(cameraMode==='outside')return exteriorScene?app.HD2DExterior.pick(r,exteriorScene.hits):null;
      var candidates = [], room = Model.room(state, currentFloor);
      if(!room.renovated){var boxHit=app.HD2DExterior.pick(r,[{kind:'box',min:[-.5,0,-.2],max:[.5,.7,.6]}]);if(boxHit)return boxHit;}
      Model.WALLS.forEach(function (name) {
        if (wallAlpha[name] < .1) return;
        var axis = name === 'north' || name === 'south' ? 2 : 0, value = name === 'north' ? -1.9 : name === 'south' ? 1.9 : name === 'east' ? 2.1 : -2.1;
        var hit = plane(r, axis, value); if (!hit) return;
        var uv = wallUV(name, hit.point); if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) return;
        candidates.push({ kind: 'wall', wall: name, distance: hit.distance, point: hit.point });
        room.wallItems.filter(function (i) { return i.wall === name; }).forEach(function (item) {
          var m = Model.ITEMS[item.id], width = axis === 2 ? 4.2 : 3.8;
          if (Math.abs(uv.u - item.u) <= m.w / width / 2 && Math.abs(uv.v - item.v) <= m.h / 2.8 / 2) candidates.push({ kind: 'item', uid: item.uid, distance: hit.distance - .03, point: hit.point });
        });
      });
      if (cameraMode !== 'wall') room.floorItems.forEach(function (item) {
        var m = Model.ITEMS[item.id];
        if (m.type === 'standee') {
          var normal = norm([camera.eye[0] - item.x, 0, camera.eye[2] - item.z]), denom = dot(r.direction, normal);
          if (Math.abs(denom) < .00001) return;
          var t = dot(sub([item.x, item.y, item.z], r.origin), normal) / denom; if (t < 0) return;
          var point = r.origin.map(function (n, i) { return n + r.direction[i] * t; }), right = [normal[2], 0, -normal[0]];
          var u = dot(sub(point, [item.x, item.y, item.z]), right) / m.w + .5, v = 1 - (point[1] - item.y) / m.h;
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
            var tx = Math.floor(m.tile % 4 * 256 + 3 + u * 249), ty = Math.floor(Math.floor(m.tile / 4) * 256 + 3 + v * 249);
            if (atlasAlpha[(ty * 1024 + tx) * 4 + 3] > 30) candidates.push({ kind: 'item', uid: item.uid, distance: t, point: point });
          }
        } else {
          var a = -item.rot * PI / 180, origin = sub(r.origin, [item.x, item.y, item.z]);
          var local = { origin: [origin[0] * Math.cos(a) - origin[2] * Math.sin(a), origin[1], origin[0] * Math.sin(a) + origin[2] * Math.cos(a)], direction: [r.direction[0] * Math.cos(a) - r.direction[2] * Math.sin(a), r.direction[1], r.direction[0] * Math.sin(a) + r.direction[2] * Math.cos(a)] };
          var low = [-m.w / 2, 0, -m.d / 2], high = [m.w / 2, m.h, m.d / 2], tmin = 0, tmax = Infinity;
          for (var axis = 0; axis < 3; axis += 1) {
            if (Math.abs(local.direction[axis]) < .00001) { if (local.origin[axis] < low[axis] || local.origin[axis] > high[axis]) return; }
            else { var t0 = (low[axis] - local.origin[axis]) / local.direction[axis], t1 = (high[axis] - local.origin[axis]) / local.direction[axis]; tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1)); }
          }
          if (tmax >= tmin && tmax > 0) candidates.push({ kind: 'item', uid: item.uid, distance: tmin, point: r.origin.map(function (n, i) { return n + r.direction[i] * tmin; }) });
        }
      });
      if (room.renovated && cameraMode === 'inside' && !editing) {
        var ground = plane(r, 1, .028);
        if (ground) SPOTS.forEach(function (s, i) { if (spotVisible(s) && Math.hypot(ground.point[0] - s.p[0], ground.point[2] - s.p[2]) < .18) candidates.push({ kind: 'spot', index: i, distance: ground.distance - .05 }); });
      }
      candidates.sort(function (a, b) { return a.distance - b.distance; }); return candidates[0] || null;
    }
    function placement(x, y, item) {
      var r = screenRay(x, y), meta = Model.ITEMS[item.id];
      if (meta.type === 'wall') {
        var w = item.wall, hit = plane(r, w === 'north' || w === 'south' ? 2 : 0, w === 'north' ? -1.88 : w === 'south' ? 1.88 : w === 'east' ? 2.08 : -2.08);
        return hit ? wallUV(w, hit.point) : null;
      }
      var ground = plane(r, 1, item.y); return ground ? { x: ground.point[0], z: ground.point[2] } : null;
    }
    // 为诊断截图定位世界坐标，不把截图或 GPU 回读放进动画循环。
    function project(p) {
      if (!vp) return null;
      if(cameraMode!=='outside')p=world(p);
      var out = [0, 0, 0, 0]; for (var i = 0; i < 4; i += 1) out[i] = vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i];
      if (out[3] <= 0) return null;
      var rect = canvas.getBoundingClientRect(); return { x: rect.left + (out[0] / out[3] + 1) / 2 * rect.width, y: rect.top + (1 - out[1] / out[3]) / 2 * rect.height };
    }
    function visibility() { if (document.hidden) { clearInteractions(); if (raf) cancelAnimationFrame(raf); raf = 0; } else {last=0;measured=slow=0;invalidate();} }
    function contextLost(event) { clearInteractions(); event.preventDefault(); lost = true; losses += 1; if (raf) cancelAnimationFrame(raf); raf = 0; onStatus(losses > 1 ? 'fallback' : '图形暂时中断，正在等待恢复'); lostTimer = setTimeout(function () { if (lost && !disposed) onStatus('fallback'); }, 2500); }
    function contextRestored() { clearTimeout(lostTimer); if (disposed) return; try { lost = false; last=0;measured=slow=0;init(); refreshTextures(); resize(); start(); onStatus('画面已恢复'); } catch (err) { onStatus('fallback'); } }
    function dispose() {
      clearInteractions();
      disposed = true; if(motionQuery&&motionQuery.removeListener)motionQuery.removeListener(motionChanged);clearTimeout(lostTimer); if (raf) cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', visibility); canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', contextRestored);
      if (!lost) { Object.keys(textures).forEach(function (k) { gl.deleteTexture(textures[k].handle); }); Object.keys(batches).forEach(function (k) { gl.deleteBuffer(batches[k].buffer); }); gl.deleteFramebuffer(reflection); gl.deleteTexture(reflectionTexture); gl.deleteRenderbuffer(reflectionDepth); gl.deleteProgram(program); }
    }
    if(motionQuery&&motionQuery.addListener)motionQuery.addListener(motionChanged);
    var atlasAlpha = assets.atlas.getContext('2d').getImageData(0, 0, 1024, 1024).data;
    init(); resize(); camera = desiredCamera(); document.addEventListener('visibilitychange', visibility); canvas.addEventListener('webglcontextlost', contextLost); canvas.addEventListener('webglcontextrestored', contextRestored); start();
    return { playInteraction: playInteraction, clearInteractions: clearInteractions, setScene: setScene, setCamera: setCamera, exitWall: exitWall, dragCamera: dragCamera, walk: walk, pick: pick, placement: placement, resize: resize, dispose: dispose, project: project, sweep: function () { sweepStart = performance.now(); invalidate(); }, stats: function () { return Object.assign({}, stats, { floor:currentFloor, outsideFar:outsideFar, interactions: interaction ? 1 : 0, rafPending: !!raf, wallMoving:wallMoving, rainActive:rainVisible(), lights:state?activeLights():[] }); }, mode: function () { return cameraMode; }, renderNow: function () { render(performance.now()); } };
  }
  app.HD2DGL = { create: create, SPOTS: SPOTS, math: { mul: mul, view: view, projection: projection, ray: ray, plane: plane, mirror: mirror, angleDelta: angleDelta, wallPoint: wallPoint, wallUV: wallUV } };
}());
