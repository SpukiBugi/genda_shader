export default `
  precision mediump float;
  
  uniform vec2 u_resolution;
  uniform sampler2D u_texture;
  uniform float u_spectrum[64];
  uniform float u_time;
  
  varying vec2 vTexCoord;
  
  void main() {
    // Get the original color from the image
    vec4 color = texture2D(u_texture, vTexCoord);
    
    // Calculate audio influence based on position
    float bass = 0.0;
    float mid = 0.0;
    float treble = 0.0;
    
    // Average first few frequencies for bass
    for(int i = 0; i < 4; i++) {
      bass += u_spectrum[i];
    }
    bass /= 4.0 * 255.0;
    
    // Middle frequencies
    for(int i = 20; i < 40; i++) {
      mid += u_spectrum[i];
    }
    mid /= 20.0 * 255.0;
    
    // High frequencies
    for(int i = 40; i < 64; i++) {
      treble += u_spectrum[i];
    }
    treble /= 24.0 * 255.0;
    
    // Modify colors based on audio
    vec3 modifiedColor = color.rgb;
    modifiedColor.r += bass * 0.5 * sin(u_time);
    modifiedColor.g += mid * 0.3 * cos(u_time * 0.5);
    modifiedColor.b += treble * 0.4 * sin(u_time * 0.7);
    
    // Add some wave distortion based on audio
    float wave = sin(vTexCoord.y * 10.0 + u_time + bass) * 0.05;
    modifiedColor += wave;
    
    gl_FragColor = vec4(modifiedColor, color.a);
  }
`;
