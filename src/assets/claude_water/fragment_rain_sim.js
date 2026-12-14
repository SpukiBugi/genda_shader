// Rain ripple – water simulation shader
// Runs every frame on a small offscreen buffer and moves the water surface
// forward with the wave equation. Ripples spread, cross, interfere, bounce
// off each other and slowly lose energy, like on a real puddle.
//
// The buffer stores: red = current height, green = previous height.
//
// All settings are in the CONFIG block below. Write values as decimals (6.0, not 6).

// Simulation buffer size in pixels (square). Higher = finer ripples but slower;
// ripples also travel more slowly across the image at higher sizes.
export const SIM_RESOLUTION = 256;
// Simulation steps per drawn frame. Higher = faster-moving waves.
export const STEPS_PER_FRAME = 2;

const simShader = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

// ============================ CONFIG ======================================
// Rain
#define DROP_CHANCE      0.0005  // chance per cell per step that a drop lands (lower = fewer drops)
#define DROP_CELL        32.0   // cell size in sim pixels; one drop at most per cell per step
#define DROP_MIN_RADIUS  1.2    // smallest drop, in sim pixels
#define DROP_MAX_RADIUS  3.5    // largest drop, in sim pixels (keep below DROP_CELL / 4)
#define DROP_STRENGTH    0.5    // how hard drops hit the water

// Water
#define WAVE_SPEED       0.2    // 0.05..0.5  how fast ripples spread (above 0.5 can become unstable)
#define SURFACE_TENSION  0.01   // 0.0..0.02  extra trailing rings behind each wave (0.0 = off)
#define DAMPING          0.98   // 0.95..0.999 how long waves last (higher = longer, but busier)
#define HEIGHT_DECAY     0.001  // pulls the surface back to flat over time
#define EDGE_ABSORB      0.06   // width of the border that absorbs waves (0.0 = waves bounce off edges)

// Mouse / touch
#define MOUSE_RADIUS        4.0   // size of the "finger" when dragging, in sim pixels
#define MOUSE_STRENGTH      0.4   // how hard dragging pushes the water (0.0 = off)
#define MOUSE_MAX_SPEED     8.0   // above this speed (sim pixels per step) the wake stops getting stronger
#define MOUSE_HOVER         0.25  // wake when just moving without pressing, relative to dragging (0.0 = off)
#define MOUSE_SPLASH_RADIUS 5.0   // size of the splash on click / tap, in sim pixels
#define MOUSE_SPLASH        1.2   // strength of the splash on click / tap (0.0 = off)
// ==========================================================================

varying vec2 vTexCoord;

uniform sampler2D uState;   // previous simulation state
uniform vec2 uTexel;        // 1.0 / simulation size
uniform float uSeed;        // new random number every step

uniform vec2 uMouseFrom;    // pointer position at the start of this step (0..1)
uniform vec2 uMouseTo;      // pointer position at the end of this step (0..1)
uniform float uMouseActive; // 1.0 when the pointer is over the canvas
uniform float uMousePressed;// 1.0 while the button / finger is down
uniform float uMouseSplash; // 1.0 on the step a click / tap starts

// Distance from p to the segment a-b
float segmentDistance(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    return length(p - (a + ab * t));
}

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}

float H(float x, float y) {
    return texture2D(uState, vTexCoord + vec2(x, y) * uTexel).r;
}

void main() {
    vec4 state = texture2D(uState, vTexCoord);
    float h  = state.r;   // height now
    float hp = state.g;   // height one step ago

    // Neighbours
    float n  = H( 0.0,  1.0), s  = H( 0.0, -1.0);
    float e  = H( 1.0,  0.0), w  = H(-1.0,  0.0);
    float ne = H( 1.0,  1.0), nw = H(-1.0,  1.0);
    float se = H( 1.0, -1.0), sw = H(-1.0, -1.0);
    float n2 = H( 0.0,  2.0), s2 = H( 0.0, -2.0);
    float e2 = H( 2.0,  0.0), w2 = H(-2.0,  0.0);

    // Laplacian using all 8 neighbours, so rings stay round instead of square.
    float lap = (4.0 * (n + s + e + w) + (ne + nw + se + sw) - 20.0 * h) / 6.0;

    // Bi-Laplacian for surface tension: short waves travel faster than long
    // ones, which produces the fine trailing rings seen on real water.
    float bilap = 20.0 * h - 8.0 * (n + s + e + w) + 2.0 * (ne + nw + se + sw)
                + (n2 + s2 + e2 + w2);

    // Wave equation step
    float velocity = (h - hp) * DAMPING;
    float newH = h + velocity + WAVE_SPEED * lap - SURFACE_TENSION * bilap;
    newH *= 1.0 - HEIGHT_DECAY;

    // Absorbing border, so waves fade out at the image edges instead of bouncing.
    vec2 uv = vTexCoord;
    float edgeDist = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
    if (EDGE_ABSORB > 0.0) {
        newH *= mix(0.85, 1.0, smoothstep(0.0, EDGE_ABSORB, edgeDist));
    }

    // Raindrops: each cell may get one drop per step, at a random spot and size.
    vec2 px = vTexCoord / uTexel;
    vec2 cell = floor(px / DROP_CELL);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 id = cell + vec2(float(i), float(j));
            if (hash12(id * 0.731 + uSeed) < DROP_CHANCE) {
                vec2 center = (id + 0.15 + 0.7 * hash22(id * 1.37 + uSeed * 1.11)) * DROP_CELL;
                float size = hash12(id * 2.13 + uSeed * 0.37);
                size *= size;   // many small drops, few big ones
                float radius = mix(DROP_MIN_RADIUS, DROP_MAX_RADIUS, size);
                vec2 d = px - center;
                // The drop pushes a dent into the surface; the rebound and
                // rings come out of the simulation by themselves.
                newH -= DROP_STRENGTH * (radius / DROP_MAX_RADIUS)
                      * exp(-dot(d, d) / (radius * radius));
            }
        }
    }

    // Mouse / touch
    if (uMouseActive > 0.5) {
        vec2 from = uMouseFrom / uTexel;   // in sim pixels
        vec2 to   = uMouseTo   / uTexel;

        // Dragging: push the water along the path moved during this step.
        // The push scales with speed, so slow and fast moves leave a
        // similar wake and holding still leaves the water to settle.
        float speed = min(length(to - from), MOUSE_MAX_SPEED);
        float force = MOUSE_STRENGTH * (speed / MOUSE_MAX_SPEED)
                    * (uMousePressed > 0.5 ? 1.0 : MOUSE_HOVER);
        float d = segmentDistance(px, from, to);
        newH -= force * exp(-d * d / (MOUSE_RADIUS * MOUSE_RADIUS));

        // Click / tap: one bigger drop
        if (uMouseSplash > 0.5) {
            vec2 ds = px - to;
            newH -= MOUSE_SPLASH * exp(-dot(ds, ds) / (MOUSE_SPLASH_RADIUS * MOUSE_SPLASH_RADIUS));
        }
    }

    gl_FragColor = vec4(newH, h, 0.0, 1.0);
}
`;

export default simShader;
