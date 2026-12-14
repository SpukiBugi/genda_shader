// Rain ripple – render shader
// Draws the image seen through the simulated water surface: refraction with
// slight colour separation, sky reflection (Fresnel), sun glints, slope
// shading and a gentle wind ripple on top.
//
// All settings are in the CONFIG block below. Write values as decimals (6.0, not 6).
const fragmentShader = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

// ============================ CONFIG ======================================
// Surface
#define NORMAL_STRENGTH  6.5    // how steep ripples look (affects everything below)
#define REFRACTION       0.1   // how strongly the image bends
#define CHROMATIC        0.15   // colour separation on strong ripples (0.0 = off)

// Light
#define LIGHT_DIR        vec3(-0.5, 0.6, 0.6)  // direction towards the light
#define SPECULAR         0.9    // glint brightness
#define SHININESS        140.0  // glint sharpness (higher = smaller, sharper glints)
#define SHADING          0.6  // brighter on slopes facing the light, darker on the others
#define REFLECTION       0.04   // how much sky the water reflects (water is about 0.02..0.05)
#define SKY_TOP          vec3(0.80, 0.86, 0.95)
#define SKY_HORIZON      vec3(0.45, 0.50, 0.58)

// Wind: slow, soft waves over the whole surface
#define WIND_STRENGTH    0.05   // 0.0 = still water between drops
#define WIND_SCALE       3.0    // size of the wind waves (higher = smaller)
#define WIND_SPEED       0.6

// Wet look
#define WETNESS          0.08   // slightly darker, richer colours (0.0 = off)
// ==========================================================================

varying vec2 vTexCoord;

uniform sampler2D uTex;      // the image
uniform sampler2D uHeight;   // simulated water height
uniform vec2 uTexel;         // 1.0 / simulation size
uniform float uTime;

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i),                  hash12(i + vec2(1.0, 0.0)), u.x),
               mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}

float windHeight(vec2 p) {
    float t = uTime * WIND_SPEED;
    return noise(p * WIND_SCALE + vec2(t, 0.6 * t)) * 0.65
         + noise(p * WIND_SCALE * 2.3 - vec2(0.8 * t, 1.2 * t)) * 0.35;
}

void main() {
    vec2 uv = vTexCoord;

    // Slope of the simulated surface
    float hL = texture2D(uHeight, uv - vec2(uTexel.x, 0.0)).r;
    float hR = texture2D(uHeight, uv + vec2(uTexel.x, 0.0)).r;
    float hD = texture2D(uHeight, uv - vec2(0.0, uTexel.y)).r;
    float hU = texture2D(uHeight, uv + vec2(0.0, uTexel.y)).r;
    vec2 grad = vec2(hR - hL, hU - hD) * 0.5 * NORMAL_STRENGTH;

    // Add the wind waves
    if (WIND_STRENGTH > 0.0) {
        float eps = 0.01;
        vec2 windGrad = vec2(windHeight(uv + vec2(eps, 0.0)) - windHeight(uv - vec2(eps, 0.0)),
                             windHeight(uv + vec2(0.0, eps)) - windHeight(uv - vec2(0.0, eps)))
                        / (2.0 * eps * WIND_SCALE);
        grad += windGrad * WIND_STRENGTH;
    }

    vec3 normal = normalize(vec3(-grad, 1.0));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);

    // Refraction with slight colour separation
    vec2 offset = normal.xy * REFRACTION;
    vec3 color;
    color.r = texture2D(uTex, clamp(uv + offset * (1.0 + CHROMATIC), 0.0, 1.0)).r;
    color.g = texture2D(uTex, clamp(uv + offset,                     0.0, 1.0)).g;
    color.b = texture2D(uTex, clamp(uv + offset * (1.0 - CHROMATIC), 0.0, 1.0)).b;

    // Wet look
    color = pow(color, vec3(1.0 + WETNESS));

    // Slope shading
    vec3 lightDir = normalize(LIGHT_DIR);
    color *= 1.0 + SHADING * (dot(normal, lightDir) - lightDir.z) / max(length(lightDir.xy), 0.001);

    // Sky reflection, stronger on steep slopes (Fresnel)
    vec3 reflected = reflect(-viewDir, normal);
    vec3 sky = mix(SKY_HORIZON, SKY_TOP, clamp(reflected.z, 0.0, 1.0));
    float fresnel = REFLECTION + (1.0 - REFLECTION) * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0);
    color = mix(color, sky, clamp(fresnel, 0.0, 1.0));

    // Sun glints
    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(normal, halfDir), 0.0), SHININESS);
    color += SPECULAR * spec;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

export default fragmentShader;
