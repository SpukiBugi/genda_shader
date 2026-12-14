export default `
precision mediump float;

uniform sampler2D uTex;
uniform float uTime;
const float TIME_SCALE = 0.45;

varying vec2 vTexCoord;

#define NUM_DROPS 40

//--------------------------------------------------
// Random
//--------------------------------------------------

float hash(float n)
{
    return fract(sin(n) * 43758.5453123);
}

vec2 hash2(float n)
{
    return vec2(
        hash(n),
        hash(n + 31.17)
    );
}

//--------------------------------------------------
// Height field
//--------------------------------------------------

float waterHeight(vec2 uv)
{
    float h = 0.0;

    for (int i = 0; i < NUM_DROPS; i++)
    {
        float fi = float(i);

        // Each drop has its own duration
        float duration = mix(0.8, 2.5, hash(fi * 12.3));

        // Independent phase
        float offsetTime = hash(fi * 45.1) * duration;

        float t = uTime * TIME_SCALE + offsetTime;

        float cycle = floor(t / duration);

        // Skip some cycles so rain is irregular
        if (step(0.35, hash(fi * 17.0 + cycle)) < 0.5)
            continue;

        float age = fract(t / duration);

        // New random position every cycle
        vec2 center = hash2(fi * 100.0 + cycle);

        float radius = age * 0.35;

        vec2 d = uv - center;

        float dist = length(d);
        float x = dist - radius;

        //--------------------------------------------------
        // Multi-frequency ripple
        //--------------------------------------------------

        float wave =
              sin(55.0 * x)
            + 0.55 * sin(110.0 * x)
            + 0.25 * sin(165.0 * x);

        // Spatial damping
        wave *= exp(-18.0 * abs(x));

        // Fade over lifetime
        wave *= exp(-6.0 * age);

        h += wave * (1.0 - age);
    }

    //--------------------------------------------------
    // Tiny background motion
    //--------------------------------------------------

    h +=
        0.008 *
        sin(uv.x * 90.0 + uTime * 1.8) *
        cos(uv.y * 75.0 - uTime * 1.3);

    return h;
}

//--------------------------------------------------

void main()
{
    vec2 uv = vTexCoord;

    float eps = 0.002;

    //--------------------------------------------------
    // Height field
    //--------------------------------------------------

    float h  = waterHeight(uv);
    float hx = waterHeight(uv + vec2(eps, 0.0));
    float hy = waterHeight(uv + vec2(0.0, eps));

    //--------------------------------------------------
    // Surface normal
    //--------------------------------------------------

    vec3 normal = normalize(vec3(
        -(hx - h),
        -(hy - h),
        0.05
    ));

    //--------------------------------------------------
    // Refraction
    //--------------------------------------------------

    vec2 offset = normal.xy * 0.05;

    vec4 color = texture2D(uTex, uv + offset);

    //--------------------------------------------------
    // Lighting
    //--------------------------------------------------

    vec3 light = normalize(vec3(-0.35, -0.45, 1.0));

    float diffuse = max(dot(normal, light), 0.0);

    float fresnel = pow(1.0 - normal.z, 3.0);

    color.rgb *= 0.90 + diffuse * 0.18;

    color.rgb += vec3(0.18, 0.22, 0.25) * fresnel;

    //--------------------------------------------------
    // Slight sharpening where surface bends
    //--------------------------------------------------

    color.rgb += abs(h) * 0.015;

    gl_FragColor = color;
}
`;
