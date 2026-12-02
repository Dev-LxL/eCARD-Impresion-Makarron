(() => {
  const hero = document.getElementById('inicio');
  const art = hero.querySelector('.banner-art');
  const canvas = art.querySelector('.banner-ribbons');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let render;
  let frame = null;
  let deadline = 0;
  let phase = 0;
  let lastDraw = 0;
  let visible = false;
  let loading = false;
  let unavailable = false;

  function makeMask(width, height) {
    const mask = document.createElement('canvas');
    mask.width = width / 2;
    mask.height = height / 2;
    const ctx = mask.getContext('2d');
    ctx.scale(mask.width / 1672, mask.height / 941);
    ctx.filter = 'blur(5px)';
    ctx.fillStyle = '#fff';

    // Inset paths follow the printed curves and keep the press outside the mask.
    const outlines = [
      'M774 1 H900 Q1001 25 1051 70 L1020 79 Q929 35 774 1 Z',
      'M1080 1 H1292 Q1504 48 1580 143 L1557 144 Q1441 39 1080 1 Z',
      'M1343 1 H1526 Q1578 38 1603 108 L1595 120 Q1508 39 1343 1 Z',
      'M0 600 Q260 827 657 911 Q300 891 0 700 Z',
      'M0 725 Q262 882 708 924 Q294 910 0 785 Z',
      'M0 807 Q265 916 711 934 Q311 944 0 871 Z',
      'M1389 939 Q1536 911 1672 870 V939 Z',
    ];
    for (const outline of outlines) ctx.fill(new Path2D(outline));
    return mask;
  }

  function makeRenderer(source) {
    const gl = canvas.getContext('webgl', {
      antialias: false, depth: false, stencil: false, premultipliedAlpha: false,
    });
    if (!gl) throw new Error('WebGL unavailable');

    function compile(type, code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }

    const vertex = compile(gl.VERTEX_SHADER, `
      attribute vec2 point;
      varying vec2 uv;
      void main() {
        gl_Position = vec4(point, 0., 1.);
        uv = point * vec2(.5, -.5) + .5;
      }
    `);
    const fragment = compile(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D banner;
      uniform sampler2D mask;
      uniform float phase;
      void main() {
        float weight = texture2D(mask, uv).a;
        if (weight < .012) discard;
        float flow = phase + 5.4 * uv.x - 3.8 * uv.y;
        vec2 displacement = vec2(
          .0046 * sin(flow) + .0016 * sin(phase - 7. * uv.y),
          .0068 * cos(flow + .6) + .0025 * sin(phase + 8. * uv.x)
        ) * weight;
        vec3 color = texture2D(banner, uv + displacement).rgb;
        gl_FragColor = vec4(color, smoothstep(.012, .18, weight));
      }
    `);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    const phaseUniform = gl.getUniformLocation(program, 'phase');
    const mesh = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const point = gl.getAttribLocation(program, 'point');
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);

    function upload(name, unit, image) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    upload('banner', 0, source);
    upload('mask', 1, makeMask(source.width, source.height));

    function resize() {
      const cssWidth = art.clientWidth;
      const limit = cssWidth <= 1000 ? 880 : 1440;
      const width = Math.min(limit, Math.round(cssWidth * Math.min(devicePixelRatio, 1.25)));
      const height = Math.round(width * source.height / source.width);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    }

    return (time, sizeChanged = false) => {
      if (sizeChanged) resize();
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(phaseUniform, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
  }

  function draw(now) {
    frame = null;
    if (!visible || document.hidden || reduced.matches || unavailable) {
      update();
      return;
    }
    if (now >= deadline) {
      canvas.hidden = true;
      return;
    }
    frame = requestAnimationFrame(draw);
    if (lastDraw && now - lastDraw < 32) return;
    if (lastDraw) phase = (phase + (now - lastDraw) * 2 * Math.PI / 14500) % (2 * Math.PI);
    lastDraw = now;
    render(phase);
  }

  async function initialise() {
    loading = true;
    try {
      const url = getComputedStyle(art).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
      const source = new Image();
      source.src = url || '';
      await source.decode();
      if (!unavailable) render = makeRenderer(source);
    } catch {
      unavailable = true;
    } finally {
      loading = false;
      update();
    }
  }

  function update(sizeChanged = false) {
    const enabled = Boolean(render) && !reduced.matches && !unavailable;
    canvas.hidden = !enabled || !visible || document.hidden || (deadline > 0 && performance.now() >= deadline);
    if (!enabled || !visible || document.hidden) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      deadline = 0;
      lastDraw = 0;
      if (!render && visible && !document.hidden && !reduced.matches && !unavailable && !loading) {
        initialise();
      }
      return;
    }
    if (!deadline) {
      deadline = performance.now() + 5000;
      render(phase, true);
      frame = requestAnimationFrame(draw);
    } else if (sizeChanged && !canvas.hidden) {
      render(phase, true);
    }
  }

  canvas.addEventListener('webglcontextlost', () => {
    unavailable = true;
    update();
  });
  reduced.addEventListener('change', () => update());
  document.addEventListener('visibilitychange', () => update());
  window.addEventListener('resize', () => update(true));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(art);
  }
})();
