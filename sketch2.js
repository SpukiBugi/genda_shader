import vertexShader from '@/assets/claude_water/vertex_claude';
import fragmentShader from '@/assets/claude_water/fragment_claude';
import simShaderSource, { SIM_RESOLUTION, STEPS_PER_FRAME } from '@/assets/claude_water/fragment_rain_sim';

// Needs p5.js 1.7 or newer (for createFramebuffer).
const s = p => {
    let img;
    let renderShader;
    let simShader;
    let stateA; // two buffers: read from one, write to the other, then swap
    let stateB;
    let uTime = 0;
    let gl;

    // Pointer state, in 0..1 coordinates with y pointing up (like the shaders)
    let prevMouse = null;
    let splashPending = false;

    const drawQuad = () => {
        p.beginShape(p.TRIANGLES);
        p.vertex(-1, -1, 0, 0, 0);
        p.vertex(1, -1, 0, 1, 0);
        p.vertex(1, 1, 0, 1, 1);
        p.vertex(-1, -1, 0, 0, 0);
        p.vertex(1, 1, 0, 1, 1);
        p.vertex(-1, 1, 0, 0, 1);
        p.endShape(p.CLOSE);
    };

    const pointerInside = () => p.mouseX >= 0 && p.mouseX <= p.width && p.mouseY >= 0 && p.mouseY <= p.height;

    const pointerUV = () => [p.mouseX / p.width, 1 - p.mouseY / p.height];

    p.preload = () => {
        img = p.loadImage('/test.jpg');
    };

    p.setup = () => {
        const myCanvas = p.createCanvas(600, 600, p.WEBGL);
        myCanvas.parent('mainCanvas');
        // Stop touch drags on the canvas from scrolling the page
        myCanvas.elt.style.touchAction = 'none';

        gl = p._renderer.GL;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        p.noStroke();
        p.textureMode(p.NORMAL);

        renderShader = p.createShader(vertexShader, fragmentShader);
        simShader = p.createShader(vertexShader, simShaderSource);

        // Half-float buffers keep negative heights and small values, and
        // still allow blending on WebGL, unlike full floats.
        const options = {
            width: SIM_RESOLUTION,
            height: SIM_RESOLUTION,
            density: 1,
            format: p.HALF_FLOAT,
            depth: false,
            antialias: false,
        };
        stateA = p.createFramebuffer(options);
        stateB = p.createFramebuffer(options);
    };

    // Also called for touch starts in p5 1.x
    p.mousePressed = () => {
        if (pointerInside()) {
            splashPending = true;
            prevMouse = pointerUV(); // no streak from the last pointer position
        }
    };

    p.draw = () => {
        uTime += 0.01;

        // Pointer movement this frame
        const inside = pointerInside();
        const mouse = pointerUV();
        if (!inside || prevMouse === null) {
            prevMouse = mouse;
        } // entering: no jump
        const from = prevMouse;

        // 1. Move the water simulation forward
        for (let i = 0; i < STEPS_PER_FRAME; i++) {
            // Spread this frame's pointer movement evenly over the steps
            const t0 = i / STEPS_PER_FRAME;
            const t1 = (i + 1) / STEPS_PER_FRAME;
            const stepFrom = [from[0] + (mouse[0] - from[0]) * t0, from[1] + (mouse[1] - from[1]) * t0];
            const stepTo = [from[0] + (mouse[0] - from[0]) * t1, from[1] + (mouse[1] - from[1]) * t1];

            stateB.begin();
            p.shader(simShader);
            simShader.setUniform('uState', stateA);
            simShader.setUniform('uTexel', [1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION]);
            simShader.setUniform('uSeed', p.random(1000));
            simShader.setUniform('uMouseFrom', stepFrom);
            simShader.setUniform('uMouseTo', stepTo);
            simShader.setUniform('uMouseActive', inside ? 1 : 0);
            simShader.setUniform('uMousePressed', inside && p.mouseIsPressed ? 1 : 0);
            simShader.setUniform('uMouseSplash', splashPending && i === 0 ? 1 : 0);
            drawQuad();
            stateB.end();
            [stateA, stateB] = [stateB, stateA];
        }

        splashPending = false;
        prevMouse = inside ? mouse : null;

        // 2. Draw the image through the water surface
        p.background(0);
        p.shader(renderShader);
        renderShader.setUniform('uTex', img);
        renderShader.setUniform('uHeight', stateA);
        renderShader.setUniform('uTexel', [1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION]);
        renderShader.setUniform('uTime', uTime);
        drawQuad();
    };
};
export default s;
