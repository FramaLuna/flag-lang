#version 450
// A shape of radius 0 or more is a rounded rectangle measured by its signed distance: shape is its
// half width, half height, corner radius and border (0 fills it), and soft blurs its edge, for shadows.
// A radius of -2 is a picture of a video drawn at its size, and shape its width, height and kind of colors: each texel has
// the light of 4 pixels in a row, and under all of them the blue and the red of 2 blocks of 2 by 2.
layout(set = 0, binding = 0) uniform sampler2D image;
layout(location = 0) in vec2 uv;
layout(location = 1) in vec4 color;
layout(location = 2) in vec2 local;
layout(location = 3) in vec4 shape;
layout(location = 4) in float soft;
layout(location = 0) out vec4 result;

vec2 blue_red(vec2 at) {
    ivec2 p = ivec2(clamp(at, vec2(0.0), floor((shape.xy - 1.0) / 2.0)));
    vec4 two = texelFetch(image, ivec2(p.x / 2, int(shape.y) + p.y), 0);
    return p.x % 2 == 0 ? two.xy : two.zw;
}

vec3 video() {
    ivec2 p = ivec2(uv * shape.xy);
    float y = texelFetch(image, ivec2(p.x / 4, p.y), 0)[p.x % 4];
    vec2 at = (vec2(p) - 0.5) / 2.0;
    vec2 near = floor(at);
    vec2 far = at - near;
    vec2 c = mix(mix(blue_red(near), blue_red(near + vec2(1.0, 0.0)), far.x), mix(blue_red(near + vec2(0.0, 1.0)), blue_red(near + 1.0), far.x), far.y) - 128.0 / 255.0;
    if (shape.w < 2.0) {
        y = (y - 16.0 / 255.0) * 255.0 / 219.0;
        c *= 255.0 / 224.0;
    }
    return mod(shape.w, 2.0) == 1.0 ? vec3(y + 1.5748 * c.y, y - 0.187324 * c.x - 0.468124 * c.y, y + 1.8556 * c.x) : vec3(y + 1.402 * c.y, y - 0.344136 * c.x - 0.714136 * c.y, y + 1.772 * c.x);
}

void main() {
    vec4 c = texture(image, uv);
    if (shape.z == -2.0) {
        c = vec4(clamp(video(), 0.0, 1.0), 1.0);
    }
    c *= color;
    if (shape.z >= 0.0) {
        vec2 q = abs(local) - shape.xy + shape.z;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - shape.z;
        if (shape.w > 0.0) {
            d = abs(d + shape.w * 0.5) - shape.w * 0.5;
        }
        c.a *= soft > 0.0 ? 1.0 - smoothstep(-soft, soft, d) : clamp(0.5 - d, 0.0, 1.0);
    }
    result = c;
}
