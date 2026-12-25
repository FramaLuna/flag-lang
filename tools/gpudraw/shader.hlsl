// The shaders of gpudraw for Direct3D 11: positions in pixels, from the top left of the target.
cbuffer Target : register(b0) { float2 size; float2 unused; };
struct In { float2 position : POSITION; float2 uv : TEXCOORD0; float4 color : COLOR; float2 local : TEXCOORD1; float4 shape : TEXCOORD2; float soft : TEXCOORD3; };
struct Out { float4 position : SV_Position; float2 uv : TEXCOORD0; float4 color : COLOR; float2 local : TEXCOORD1; float4 shape : TEXCOORD2; float soft : TEXCOORD3; };
Out vertex_main(In i) {
    Out o;
    o.position = float4(i.position.x / size.x * 2.0 - 1.0, 1.0 - i.position.y / size.y * 2.0, 0.0, 1.0);
    o.uv = i.uv; o.color = i.color; o.local = i.local; o.shape = i.shape; o.soft = i.soft;
    return o;
}
Texture2D image : register(t0);
SamplerState taken : register(s0);
float2 blue_red(float2 at, float4 shape) {
    int2 p = int2(clamp(at, 0.0, floor((shape.xy - 1.0) / 2.0)));
    float4 two = image.Load(int3(p.x / 2, int(shape.y) + p.y, 0));
    return p.x % 2 == 0 ? two.xy : two.zw;
}
float3 video(float2 uv, float4 shape) {
    int2 p = int2(uv * shape.xy);
    float y = image.Load(int3(p.x / 4, p.y, 0))[p.x % 4];
    float2 at = (float2(p) - 0.5) / 2.0;
    float2 corner = floor(at);
    float2 part = at - corner;
    float2 c = lerp(lerp(blue_red(corner, shape), blue_red(corner + float2(1.0, 0.0), shape), part.x), lerp(blue_red(corner + float2(0.0, 1.0), shape), blue_red(corner + 1.0, shape), part.x), part.y) - 128.0 / 255.0;
    if (shape.w < 2.0) { y = (y - 16.0 / 255.0) * 255.0 / 219.0; c *= 255.0 / 224.0; }
    return fmod(shape.w, 2.0) == 1.0 ? float3(y + 1.5748 * c.y, y - 0.187324 * c.x - 0.468124 * c.y, y + 1.8556 * c.x) : float3(y + 1.402 * c.y, y - 0.344136 * c.x - 0.714136 * c.y, y + 1.772 * c.x);
}
float4 pixel_main(Out i) : SV_Target {
    float4 c = image.Sample(taken, i.uv);
    if (i.shape.z == -2.0) { c = float4(saturate(video(i.uv, i.shape)), 1.0); }
    c *= i.color;
    if (i.shape.z >= 0.0) {
        float2 q = abs(i.local) - i.shape.xy + i.shape.z;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - i.shape.z;
        if (i.shape.w > 0.0) { d = abs(d + i.shape.w * 0.5) - i.shape.w * 0.5; }
        c.a *= i.soft > 0.0 ? 1.0 - smoothstep(-i.soft, i.soft, d) : saturate(0.5 - d);
    }
    return c;
}
