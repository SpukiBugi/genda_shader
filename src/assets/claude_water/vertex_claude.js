// Rain ripple – vertex shader
// The quad in the sketch is already given in clip space (-1..1),
// so the positions are passed straight through with no matrices.
const vertexShader = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;

varying vec2 vTexCoord;

void main() {
    vTexCoord = aTexCoord;
    gl_Position = vec4(aPosition, 1.0);
}
`;

export default vertexShader;
