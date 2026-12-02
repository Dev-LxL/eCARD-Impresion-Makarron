(() => {
  const hero = document.getElementById('inicio');
  const canvas = hero.querySelector('.banner-ribbons');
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
    ctx.filter = 'blur(10px)';
    ctx.fillStyle = '#fff';

    // Trace only the ribbons, with clearances around the press, paper and CMYN.
    const outlines = [
      'M41 476 C188 267 391 103 635 41 C775 8 927 17 986 60 C766 37 543 160 444 286 C395 360 398 425 393 477 C288 497 203 517 151 533 Z',
      'M599 267 C614 142 746 61 910 62 C1042 63 1139 133 1167 242 L1157 344 L1137 388 C1139 291 1093 202 1002 156 C920 113 824 118 745 175 C666 235 639 312 738 409 C661 398 588 343 599 267 Z',
      'M733 230 C790 158 882 147 949 169 C1026 193 1062 250 1056 321 C1052 396 976 464 880 467 C821 470 766 453 726 427 C827 449 907 421 947 370 C989 306 969 249 919 216 C868 182 792 193 733 230 Z',
      'M1220 357 C1325 384 1412 419 1478 449 C1550 473 1630 450 1672 449 L1672 941 L731 941 C939 870 1110 841 1324 753 C1471 691 1593 645 1633 568 C1660 514 1583 490 1509 463 C1407 435 1311 400 1220 357 Z',
    ];
    for (const outline of outlines) ctx.fill(new Path2D(outline));

    // These regions always render directly from the unchanged CSS background.
    ctx.filter = 'blur(5px)';
    ctx.globalCompositeOperation = 'destination-out';
    const mark = new Path2D();
    mark.ellipse(842, 307, 91, 91, 0, 0, Math.PI * 2);
    mark.rect(825, 200, 34, 219);
    mark.rect(732, 286, 217, 40);
    ctx.fill(mark);
    ctx.fill(new Path2D('M1169 0 H1672 V401 L1557 448 L1284 369 L1169 336 Z'));
    ctx.fill(new Path2D('M0 460 Q133 531 294 574 L331 737 L0 805 Z'));
    ctx.filter = 'none';
    const symbol = new Path2D();
    symbol.ellipse(842, 307, 80, 80, 0, 0, Math.PI * 2);
    symbol.rect(831, 207, 22, 204);
    symbol.rect(740, 294, 201, 25);
    ctx.fill(symbol);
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
      uniform vec2 fade;
      void main() {
        float weight = texture2D(mask, uv).a;
        if (weight < .012) discard;
        float flow = phase + 5.4 * uv.x - 3.8 * uv.y;
        vec2 displacement = vec2(
          .0046 * sin(flow) + .0016 * sin(phase - 7. * uv.y),
          .0068 * cos(flow + .6) + .0025 * sin(phase + 8. * uv.x)
        ) * weight;
        vec3 color = texture2D(banner, uv + displacement).rgb;
        float cover = clamp((uv.y - fade.x) / (fade.y - fade.x), 0., 1.);
        color = mix(color, vec3(249., 235., 220.) / 255., cover);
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
    const fadeUniform = gl.getUniformLocation(program, 'fade');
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
      const cssWidth = hero.clientWidth;
      const limit = cssWidth <= 1000 ? 880 : 1440;
      const width = Math.min(limit, Math.round(cssWidth * Math.min(devicePixelRatio, 1.25)));
      const height = Math.round(width * source.height / source.width);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      // Match the existing mobile background gradient in image coordinates.
      const cssHeight = cssWidth * source.height / source.width;
      const vw = innerWidth / cssHeight;
      if (innerWidth <= 1000) gl.uniform2f(fadeUniform, .32 * vw, .55 * vw);
      else gl.uniform2f(fadeUniform, 2, 3);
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
    if (now >= deadline) return;
    frame = requestAnimationFrame(draw);
    if (lastDraw && now - lastDraw < 32) return;
    if (lastDraw) phase = (phase + (now - lastDraw) * 2 * Math.PI / 14500) % (2 * Math.PI);
    lastDraw = now;
    render(phase);
  }

  async function initialise() {
    loading = true;
    try {
      const url = getComputedStyle(hero).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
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
    canvas.hidden = !enabled;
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
    } else if (sizeChanged) {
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
    }).observe(hero);
  }
})();
