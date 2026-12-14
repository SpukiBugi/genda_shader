// Rain ripple – fragment shader
// Raindrops land at random spots in a grid of cells. Each drop sends out
// an expanding ring that fades over time. The rings bend the image
// (refraction) and add a faint highlight where they catch the light.
//
// All settings are in the CONFIG block below. Write every value as a
// decimal number (6.0, not 6), because GLSL won't mix ints and floats.
const fragmentShader = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

// ============================ CONFIG ======================================
// Amount of rain
#define DENSITY        0.75   // 0.0..1.0 share of cells that get a drop (lower = fewer)
#define DROP_SPEED     0.8    // how often each cell gets a new drop
#define SCALE          4.0    // cells across the image (lower = bigger, sparser drops)

// Second, finer layer of drops
#define LAYER2         0.6    // 0.0..1.0 strength (0.0 = turned off)
#define LAYER2_SCALE   10.0   // cells across the image for this layer
#define LAYER2_SPEED   1.3    // speed relative to the first layer

// Ring shape
#define RING_FREQ      28.0   // ring spacing (higher = more, tighter rings)
#define RING_WIDTH     55.0   // band thickness (higher = thinner band)
#define MAX_RADIUS     1.0    // how far a ring spreads, in cells (keep <= 1.0)

// Look
#define REFRACTION     0.03  // how strongly the image bends
#define HIGHLIGHT      0.35   // glint brightness
#define SHADOW         0.15   // shading on the dark side of rings
#define ASPECT         1.0    // canvas width / height (600x600 = 1.0)
// ==========================================================================

varying vec2 vTexCoord;

uniform sampler2D uTex;
uniform float uTime;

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

// Returns the ripple slope (xy) for one layer of drops.
vec2 rippleLayer(vec2 uv, float scale, float t, float seed) {
    vec2 p = uv * scale;
    vec2 cell = floor(p);
    vec2 slope = vec2(0.0);

    // Check neighbouring cells too, so rings can cross cell borders.
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 offset = vec2(float(i), float(j));
            vec2 id = cell + offset + seed;

            float life = t * DROP_SPEED + hash12(id);
            float cycle = floor(life);   // which drop this is
            float phase = fract(life);   // 0 = impact, 1 = gone

            // Density: skip this drop unless the cell's random value is below it.
            if (hash12(id + cycle * 3.7) > DENSITY) continue;

            // A new random landing spot for each drop.
            vec2 center = cell + offset + 0.15 + 0.7 * hash22(id + cycle * 17.31);

            vec2 d = p - center;
            float dist = length(d);
            if (dist < 1e-4) continue;

            float x = dist - phase * MAX_RADIUS;

            float envelope = exp(-x * x * RING_WIDTH);
            envelope *= smoothstep(0.05, -0.02, x);   // rings only behind the wavefront
            float fade = (1.0 - phase) * (1.0 - phase);

            float s = cos(x * RING_FREQ) * envelope * fade;
            slope += (d / dist) * s;
        }
    }
    return slope;
}

void main() {
    vec2 uv = vTexCoord;

    // Keep the rings round on non-square canvases.
    vec2 rippleUV = vec2(uv.x * ASPECT, uv.y);

    vec2 slope = rippleLayer(rippleUV, SCALE, uTime, 0.0);
    if (LAYER2 > 0.0) {
        slope += rippleLayer(rippleUV, LAYER2_SCALE, uTime * LAYER2_SPEED, 91.7) * LAYER2;
    }

    // Refraction: shift the lookup coordinate along the slope.
    vec2 distortedUV = clamp(uv + slope * REFRACTION, 0.0, 1.0);
    vec3 color = texture2D(uTex, distortedUV).rgb;

    // Glints and shadow give the rings some volume.
    vec2 lightDir = normalize(vec2(-0.6, 0.8));
    float lit = dot(slope, lightDir);
    color += HIGHLIGHT * max(lit, 0.0) * max(lit, 0.0);
    color *= 1.0 - SHADOW * max(-lit, 0.0);

    gl_FragColor = vec4(color, 1.0);
}
`;

export default fragmentShader;
